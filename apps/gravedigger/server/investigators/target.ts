import { z } from 'zod';

const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

/** Accepts `owner/name` or a GitHub address and returns `owner/name`. */
export function parseRepo(input: string): string | null {
  const repo = input
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '');
  const name = repo.split('/')[1];
  return REPO.test(repo) && name !== '.' && name !== '..' ? repo : null;
}

export const targetSchema = z.strictObject({
  repo: z
    .string()
    .max(300)
    .transform((value, ctx) => {
      const repo = parseRepo(value);
      if (repo) return repo;
      ctx.addIssue('Enter a public GitHub repository as owner/name or its address');
      return z.NEVER;
    }),
  branch: z
    .string()
    .max(100)
    .regex(/^(?!.*\.\.)[A-Za-z0-9._\-/]+$/, 'That branch name is not supported')
    .optional(),
});

export type Target = z.infer<typeof targetSchema>;
