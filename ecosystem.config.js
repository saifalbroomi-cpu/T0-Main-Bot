module.exports = {
  apps: [
    {
      name: 'T0-MAIN',
      script: 'apps/bot-main/index.js',
      watch: false,
    },
    {
      name: 'T0-ADMIN',
      script: 'apps/bot-admin/index.js',
      watch: false,
    },
  ],
};
