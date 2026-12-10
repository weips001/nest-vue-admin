module.exports = {
  apps: [
    {
      name: 'nva',
      cwd: __dirname,
      script: 'dist/apps/admin-api/main.js',
      exec_mode: 'fork',
      instances: 1,
    },
  ],
};
