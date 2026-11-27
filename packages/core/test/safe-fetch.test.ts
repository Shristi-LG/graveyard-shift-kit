import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { createSafeFetch, isPublicAddress } from '@gsk/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '93.184.215.14', '2606:4700:4700::1111'])('allows %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::a9fe:a9fe',
    '2002:a9fe:a9fe::1',
    'fc00::1',
    'fe80::1',
    'ff02::1',
    'not-an-address',
  ])('blocks %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe('createSafeFetch', () => {
  const server = createServer((req, res) => {
    if (req.url === '/ok') return res.end('hello');
    if (req.url === '/big') return res.end('x'.repeat(5000));
    if (req.url === '/bomb') {
      res.setHeader('content-encoding', 'gzip');
      return res.end(gzipSync('x'.repeat(100_000)));
    }
    if (req.url === '/loop') return res.writeHead(302, { location: '/loop' }).end();
    if (req.url === '/hop') return res.writeHead(302, { location: '/ok' }).end();
    if (req.url === '/escape') {
      return res.writeHead(302, { location: 'http://169.254.169.254/' }).end();
    }
    if (req.url === '/echo') {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      return req.on('end', () => res.end(`${req.method} ${body}`));
    }
    // Anything else never answers.
  });
  let base = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  // Lets these tests reach the local server, and nothing else private.
  const local = createSafeFetch({
    isAllowedAddress: (ip) => ip === '127.0.0.1',
    maxBytes: 1000,
    timeoutMs: 500,
  });

  it('returns the response', async () => {
    const res = await local(`${base}/ok`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('hello');
  });

  it('sends a POST body', async () => {
    const res = await local(`${base}/echo`, { method: 'POST', body: '{"a":1}' });
    expect(await res.text()).toBe('POST {"a":1}');
  });

  it('follows a redirect and reports the final address', async () => {
    const res = await local(`${base}/hop`);
    expect(res.url).toBe(`${base}/ok`);
  });

  it.each([
    ['/big', /larger than/],
    ['/bomb', /larger than/i],
    ['/loop', /Too many redirects/],
    ['/escape', /Blocked address/],
    ['/hang', /abort|timeout/i],
  ])('rejects %s', async (path, reason) => {
    await expect(local(`${base}${path}`)).rejects.toThrow(reason);
  });

  it.each([
    'http://127.0.0.1/',
    'http://localhost/',
    'http://[::1]/',
    'http://2130706433/',
    'http://169.254.169.254/latest/meta-data',
    'file:///etc/passwd',
    'http://user:pass@example.com/',
  ])('blocks %s by default', async (url) => {
    await expect(createSafeFetch({ timeoutMs: 2000 })(url)).rejects.toThrow(
      /Blocked|Only http|credentials|larger/,
    );
  });
});
