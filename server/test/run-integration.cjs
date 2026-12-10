const { spawnSync } = require('node:child_process');
const path = require('node:path');
const target = process.env.TEST_DATABASE_URL;
if (!target || target === process.env.DATABASE_URL) {
  console.error('NOT RUN: set an independent TEST_DATABASE_URL for MySQL integration tests; production DATABASE_URL is never reused.');
  process.exit(2);
}
const url = new URL(target);
if (url.protocol !== 'mysql:' || !/test/i.test(url.pathname)) throw new Error('TEST_DATABASE_URL must point to a dedicated MySQL database whose name contains test');
const env = { ...process.env, NODE_ENV:'test', DATABASE_URL:target };
for (const args of [['node_modules/prisma/build/index.js','migrate','deploy'],['node_modules/jest/bin/jest.js','--config','test/jest-integration.config.cjs','--runInBand']]) {
  const result = spawnSync(process.execPath,args,{cwd:path.resolve(__dirname,'..'),env,stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status || 1);
}
