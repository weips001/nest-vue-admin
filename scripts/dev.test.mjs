import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { supervise } from './dev.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const captureSpawns = `
  import childProcess from 'node:child_process';
  import { syncBuiltinESMExports } from 'node:module';
  import { EventEmitter } from 'node:events';
  childProcess.spawn = (command, args, options) => {
    const commandArgs = process.platform === 'win32' ? args.slice(4) : args;
    console.log(JSON.stringify({ args: commandArgs, authMode: options.env.WX_AUTH_MODE, payMode: options.env.WX_PAY_MODE }));
    const child = new EventEmitter();
    child.kill = () => {};
    return child;
  };
  syncBuiltinESMExports();
`;

for (const { mode, expectedScripts, authMode, payMode } of [
  { mode: undefined, expectedScripts: ['dev:admin', 'dev'], authMode: 'wechat', payMode: 'disabled' },
  { mode: 'admin', expectedScripts: ['dev:admin', 'dev'], authMode: 'wechat', payMode: 'disabled' },
  { mode: 'wx', expectedScripts: ['dev:wx', 'dev:mp-weixin'], authMode: 'wechat', payMode: 'disabled' },
  { mode: 'all', expectedScripts: ['dev:admin', 'dev:wx', 'dev', 'dev:mp-weixin'], authMode: 'wechat', payMode: 'disabled' },
  { mode: 'demo', expectedScripts: ['dev:admin', 'dev:wx', 'dev', 'dev:mp-weixin'], authMode: 'mock', payMode: 'mock' },
]) {
  test(`${mode ?? 'default'} startup selects the intended services and authentication mode`, () => {
    const result = spawnSync(process.execPath, [
      '--import', `data:text/javascript,${encodeURIComponent(captureSpawns)}`,
      fileURLToPath(new URL('./dev.mjs', import.meta.url)),
      ...(mode ? [mode] : []),
    ], {
      encoding: 'utf8',
      env: { ...process.env, WX_AUTH_MODE: 'wechat', WX_PAY_MODE: 'disabled' },
    });
    assert.equal(result.status, 0, result.stderr);
    const children = result.stdout.trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(children.map(child => child.args.at(-1)), expectedScripts);
    assert.ok(children.every(child => child.authMode === authMode && child.payMode === payMode));
  });
}

function fixture() {
  const signal = new EventEmitter();
  const children = [];
  const exits = [];
  const spawn = () => {
    const child = new EventEmitter();
    child.kill = () => { child.killed = true; };
    children.push(child);
    return child;
  };
  supervise([['server', 'dev'], ['web', 'dev']], { spawn, signal, exit: code => exits.push(code) });
  return { signal, children, exits };
}
test('a child failure stops siblings and propagates its exit code', () => {
  const { children, exits } = fixture();
  children[0].emit('exit', 7);
  assert.equal(children[1].killed, true);
  assert.deepEqual(exits, [7]);
});
test('a spawn error stops siblings and returns failure', () => {
  const { children, exits } = fixture();
  children[0].emit('error', new Error('not found'));
  assert.equal(children[1].killed, true);
  assert.deepEqual(exits, [1]);
});
test('Ctrl+C stops every child once', () => {
  const { signal, children, exits } = fixture();
  signal.emit('SIGINT');
  children[0].emit('exit', null);
  assert.ok(children.every(child => child.killed));
  assert.deepEqual(exits, [130]);
});
