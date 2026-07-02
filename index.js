const { startBot } = require('./utils/botRuntime');

// Backward-compatible entrypoint. Existing `npm start` and old PM2 configs now
// start the member-facing MAIN bot only. Use `npm run start:admin` for Admin.
startBot('main').catch(error => {
  console.error('[T-0 MAIN] Startup failed:', error);
  process.exit(1);
});
