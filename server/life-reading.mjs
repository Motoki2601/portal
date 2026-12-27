import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const hostKey = 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl\n';

// The repository, branch and file are fixed; request input never reaches git.
export function createLifeReadingReader(privateKey, run = exec) {
  if (!privateKey) return null;
  return async () => {
    const directory = await mkdtemp(join(tmpdir(), 'life-reading-'));
    try {
      const key = join(directory, 'key');
      const hosts = join(directory, 'known_hosts');
      await writeFile(key, privateKey, { mode: 0o600 });
      await writeFile(hosts, hostKey, { mode: 0o600 });
      const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: `ssh -i ${key} -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${hosts} -o BatchMode=yes` };
      await run('git', ['clone', '--quiet', '--depth=1', '--no-checkout', '--branch', 'main', 'git@github.com:Motoki2601/life.git', join(directory, 'repo')], { env, timeout: 30000, maxBuffer: 1024 * 1024 });
      const result = await run('git', ['-C', join(directory, 'repo'), 'show', 'HEAD:notes/reading_log.md'], { env, timeout: 10000, maxBuffer: 1024 * 1024, encoding: 'utf8' });
      return result.stdout;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  };
}
