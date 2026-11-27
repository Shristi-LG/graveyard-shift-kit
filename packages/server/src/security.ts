import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from './errors';

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** Compares secrets without revealing, through timing, how much matched. */
export function secretsMatch(given: string, expected: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(expected)));
}

export const newOwnerKey = () => randomBytes(32).toString('base64url');

export const isOwnerKey = (value: string) => /^[\w-]{32,100}$/.test(value);

export function requireOwnerHash(req: Request): string {
  const key = req.get('x-owner-key');
  if (!key || !isOwnerKey(key)) {
    throw new HttpError(401, 'OWNER_KEY_REQUIRED', 'A valid x-owner-key is required');
  }
  return sha256(key);
}

/** Limits requests per IP address per minute. */
export function limiter(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, 'RATE_LIMITED', 'Too many requests. Wait a minute.')),
  });
}
