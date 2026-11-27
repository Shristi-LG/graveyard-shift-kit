/**
 * Fetching on behalf of a user: only public addresses, with a time limit and a size cap.
 * The address check runs inside the connection's DNS lookup, so a hostname cannot
 * pass the check and then resolve to a private address when connecting.
 */
import { lookup as dnsLookup } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import type { SafeFetch } from './types';

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // includes the cloud metadata address
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}

// For IPv6, allow only global unicast, minus ranges that can tunnel to IPv4.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const blockedV6 = new BlockList();
blockedV6.addSubnet('2001::', 23, 'ipv6');
blockedV6.addSubnet('2001:db8::', 32, 'ipv6');
blockedV6.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) {
    return globalV6.check(address, 'ipv6') && !blockedV6.check(address, 'ipv6');
  }
  return false;
}

export class FetchBlockedError extends Error {
  override name = 'FetchBlockedError';
}

/** No request may ask for more than this. */
const MAX_BYTES_CEILING = 15 * 1024 * 1024;

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  /** Replaceable so tests can reach a local server. */
  isAllowedAddress?: (address: string) => boolean;
}

export function createSafeFetch({
  timeoutMs = 10_000,
  maxBytes = 2 * 1024 * 1024,
  maxRedirects = 3,
  userAgent = 'GraveyardShiftKit/0.1',
  isAllowedAddress = isPublicAddress,
}: SafeFetchOptions = {}): SafeFetch {
  const lookup: LookupFunction = (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, '', 4);
      const first = addresses[0];
      if (!first || !addresses.every((a) => isAllowedAddress(a.address))) {
        return callback(new FetchBlockedError(`Blocked address for ${hostname}`), '', 4);
      }
      if (options.all) return callback(null, addresses);
      callback(null, first.address, first.family);
    });
  };

  function send(
    url: URL,
    method: string,
    headers: Headers,
    body: string | undefined,
    signal: AbortSignal,
    limit: number,
  ): Promise<{ message: IncomingMessage; data: Buffer }> {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new FetchBlockedError('Only http and https addresses are allowed');
    }
    if (url.username || url.password) {
      throw new FetchBlockedError('Addresses with credentials are not allowed');
    }
    // A literal IP address skips DNS lookup, so check it here.
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host) && !isAllowedAddress(host)) {
      throw new FetchBlockedError(`Blocked address ${host}`);
    }

    const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
    return new Promise((resolve, reject) => {
      const req = request(
        url,
        {
          method,
          headers: Object.fromEntries(headers),
          lookup,
          signal,
          agent: false,
        },
        (message) => {
          const chunks: Buffer[] = [];
          let size = 0;
          message.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > limit) {
              // Reject first: the response can still end normally after this.
              reject(new Error(`Response is larger than ${limit} bytes`));
              req.destroy();
            } else {
              chunks.push(chunk);
            }
          });
          message.on('error', reject);
          message.on('end', () => resolve({ message, data: Buffer.concat(chunks) }));
        },
      );
      req.on('error', reject);
      req.end(body);
    });
  }

  function decompress(data: Buffer, encoding: string | undefined, limit: number): Buffer {
    const options = { maxOutputLength: limit };
    if (encoding === 'gzip') return gunzipSync(data, options);
    if (encoding === 'deflate') return inflateSync(data, options);
    if (encoding === 'br') return brotliDecompressSync(data, options);
    return data;
  }

  return async function safeFetch(input, init = {}) {
    if (init.body != null && typeof init.body !== 'string') {
      throw new TypeError('safeFetch only sends string bodies');
    }
    const limit = Math.min(init.maxBytes ?? maxBytes, MAX_BYTES_CEILING);
    let url = new URL(input);
    let method = (init.method ?? 'GET').toUpperCase();
    let body = init.body ?? undefined;
    const headers = new Headers(init.headers);
    if (!headers.has('user-agent')) headers.set('user-agent', userAgent);
    headers.set('accept-encoding', 'identity');

    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;

    for (let redirects = 0; ; redirects += 1) {
      if (body !== undefined) {
        headers.set('content-length', String(Buffer.byteLength(body)));
      }
      const { message, data } = await send(url, method, headers, body, signal, limit);
      const status = message.statusCode ?? 502;
      const location = message.headers.location;

      if (location && [301, 302, 303, 307, 308].includes(status)) {
        if (redirects >= maxRedirects) throw new Error('Too many redirects');
        const next = new URL(location, url);
        if (next.origin !== url.origin) {
          headers.delete('authorization');
          headers.delete('cookie');
        }
        if (status === 303 || (status < 303 && method === 'POST')) {
          method = 'GET';
          body = undefined;
          headers.delete('content-length');
          headers.delete('content-type');
        }
        url = next;
        continue;
      }

      const responseHeaders = new Headers();
      for (const [name, value] of Object.entries(message.headers)) {
        if (value === undefined) continue;
        for (const item of Array.isArray(value) ? value : [value]) {
          responseHeaders.append(name, item);
        }
      }
      const hasBody = method !== 'HEAD' && ![204, 205, 304].includes(status);
      const response = new Response(
        hasBody
          ? new Uint8Array(decompress(data, message.headers['content-encoding'], limit))
          : null,
        { status, headers: responseHeaders },
      );
      Object.defineProperty(response, 'url', { value: url.href });
      return response;
    }
  };
}
