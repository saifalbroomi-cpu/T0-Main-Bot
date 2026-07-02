const { startBot } = require('../../utils/botRuntime');

startBot('admin').catch(error => {
  console.error('[T-0 Admin] Startup failed:', error);
  process.exit(1);
});
