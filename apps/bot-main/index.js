const { startBot } = require('../../utils/botRuntime');

startBot('main').catch(error => {
  console.error('[T-0 MAIN] Startup failed:', error);
  process.exit(1);
});
