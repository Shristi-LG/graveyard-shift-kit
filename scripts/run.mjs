// Windows terminals sometimes use "d:\" while Node resolves files as "D:\".
// Vite and Vitest then load modules twice and fail. This reruns an npm script
// from the folder's canonical path. It changes nothing on Linux or macOS.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync.native(join(import.meta.dirname, '..'));
const result = spawnSync(`npm run ${process.argv.slice(2).join(' ')}`, {
  cwd: root,
  stdio: 'inherit',
  shell: true,
});
process.exit(result.status ?? 1);
