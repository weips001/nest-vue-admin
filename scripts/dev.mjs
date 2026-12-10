import { spawn as nodeSpawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function supervise(commands, { spawn = nodeSpawn, signal = process, exit = code => { process.exitCode = code; }, env = process.env } = {}) {
  const children = [];
  let stopped = false;
  function stop(code) {
    if (stopped) return;
    stopped = true;
    for (const child of children) {
      if (spawn === nodeSpawn && process.platform === 'win32' && child.pid) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        if (spawn === nodeSpawn && process.platform !== 'win32' && child.pid) {
          try { process.kill(-child.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
        } else child.kill('SIGTERM');
      }
    }
    signal.removeListener('SIGINT', interrupt);
    signal.removeListener('SIGTERM', terminate);
    exit(code);
  }
  const interrupt = () => stop(130);
  const terminate = () => stop(143);
  signal.once('SIGINT', interrupt);
  signal.once('SIGTERM', terminate);
  for (const [directory, script] of commands) {
    const args = ['--dir', directory, 'run', script];
    const windows = process.platform === 'win32';
    const child = spawn(windows ? 'cmd.exe' : 'pnpm', windows ? ['/d', '/s', '/c', 'pnpm.cmd', ...args] : args, {
      cwd: path.resolve(fileURLToPath(new URL('..', import.meta.url))), stdio: 'inherit', env, windowsHide: true, detached: !windows,
    });
    children.push(child);
    child.once('error', () => stop(1));
    child.once('exit', (code, reason) => stop(code ?? (reason === 'SIGINT' ? 130 : 1)));
    if (stopped) break;
  }
  return { stop };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] || 'admin';
  const commands = mode === 'all' || mode === 'demo'
    ? [['server', 'dev:admin'], ['server', 'dev:wx'], ['web', 'dev'], ['miniapp', 'dev:mp-weixin']]
    : mode === 'wx' ? [['server', 'dev:wx'], ['miniapp', 'dev:mp-weixin']] : [['server', 'dev:admin'], ['web', 'dev']];
  const env = mode === 'demo' ? { ...process.env, WX_AUTH_MODE: 'mock', WX_PAY_MODE: 'mock', NODE_ENV: 'development' } : process.env;
  supervise(commands, { env });
}
