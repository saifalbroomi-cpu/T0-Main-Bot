const MAIN_COMMAND_FILES = [
  'commands/fun/8ball.js',
  'commands/fun/games.js',
  'commands/fun/poll.js',
  'commands/fun/roll.js',
  'commands/utility/achievements.js',
  'commands/utility/afk.js',
  'commands/utility/ark.js',
  'commands/utility/ask.js',
  'commands/utility/business.js',
  'commands/utility/economy.js',
  'commands/utility/economyShortcuts.js',
  'commands/utility/econShortcut.js',
  'commands/utility/gambling.js',
  'commands/utility/help.js',
  'commands/utility/infoShortcuts.js',
  'commands/utility/invest.js',
  'commands/utility/invites.js',
  'commands/utility/jobs.js',
  'commands/utility/leaderboard.js',
  'commands/utility/market.js',
  'commands/utility/marketconfig.js',
  'commands/utility/profile.js',
  'commands/utility/rank.js',
  'commands/utility/shop.js',
  'commands/utility/stock.js',
  'commands/utility/stockPanel.js',
  'commands/utility/suggest.js',
  'commands/utility/vc.js',
];

const ADMIN_COMMAND_FILES = [
  'commands/moderation/achievementroles.js',
  'commands/moderation/automod.js',
  'commands/moderation/ban.js',
  'commands/moderation/botstatuslog.js',
  'commands/moderation/case.js',
  'commands/moderation/clearwarns.js',
  'commands/moderation/dashboard.js',
  'commands/moderation/givexp.js',
  'commands/moderation/kick.js',
  'commands/moderation/modcoins.js',
  'commands/moderation/moderation.js',
  'commands/moderation/purge.js',
  'commands/moderation/quarantine.js',
  'commands/moderation/reactionrole.js',
  'commands/moderation/role.js',
  'commands/moderation/security.js',
  'commands/moderation/shortcuts.js',
  'commands/moderation/takexp.js',
  'commands/moderation/timeout.js',
  'commands/moderation/warn.js',
  'commands/moderation/warnings.js',
  'commands/moderation/warningsShortcut.js',
  'commands/utility/backup.js',
  'commands/utility/business.js',
  'commands/utility/counting.js',
  'commands/utility/customcommand.js',
  'commands/utility/embed.js',
  'commands/utility/giveaway.js',
  'commands/utility/logs.js',
  'commands/utility/suggest.js',
  'commands/utility/ticket.js',
  'commands/utility/welcome.js',
];

const MAIN_ONLY_COMMANDS = new Set([
  'business',
  'biz',
  'suggest',
  'sg',
]);

const ADMIN_ONLY_COMMANDS = new Set([
  'businessadmin',
  'ba',
  'suggestconfig',
  'scfg',
]);

const MAIN_EXCLUDED_COMMANDS = new Set([...ADMIN_ONLY_COMMANDS]);
const ADMIN_EXCLUDED_COMMANDS = new Set([...MAIN_ONLY_COMMANDS]);

const MAIN_EVENT_FILES = [
  'events/interactionCreate.js',
  'events/messageCreate.js',
  'events/arkHandler.js',
  'events/stockPanelHandler.js',
  'events/suggestionHandler.js',
  'events/voiceAchievementTracker.js',
  'events/voiceXP.js',
];

const ADMIN_EVENT_FILES = [
  'events/interactionCreate.js',
  'events/automod.js',
  'events/buttonInteraction.js',
  'events/guildMemberAdd.js',
  'events/guildMemberRemove.js',
  'events/inviteCreate.js',
  'events/inviteDelete.js',
  'events/logging.js',
  'events/reactionRoleHandler.js',
  'events/securityAntiNuke.js',
  'events/ticketHandler.js',
];

const profiles = {
  main: {
    id: 'main',
    label: 'T-0 MAIN',
    tokenEnv: 'T0_MAIN_TOKEN',
    clientIdEnv: 'T0_MAIN_CLIENT_ID',
    legacyTokenEnv: 'BOT_TOKEN',
    legacyClientIdEnv: 'CLIENT_ID',
    commandFiles: MAIN_COMMAND_FILES,
    excludedCommandNames: MAIN_EXCLUDED_COMMANDS,
    eventFiles: MAIN_EVENT_FILES,
    engines: {
      presence: true,
      stockMarket: true,
      serverStats: false,
      inviteTracker: false,
      statusLogs: true,
    },
  },
  admin: {
    id: 'admin',
    label: 'T-0 Admin',
    tokenEnv: 'T0_ADMIN_TOKEN',
    clientIdEnv: 'T0_ADMIN_CLIENT_ID',
    legacyTokenEnv: 'ADMIN_BOT_TOKEN',
    legacyClientIdEnv: 'ADMIN_CLIENT_ID',
    commandFiles: ADMIN_COMMAND_FILES,
    excludedCommandNames: ADMIN_EXCLUDED_COMMANDS,
    eventFiles: ADMIN_EVENT_FILES,
    engines: {
      presence: true,
      stockMarket: false,
      serverStats: true,
      inviteTracker: true,
      statusLogs: true,
    },
  },
};

function getBotProfile(profileId) {
  const profile = profiles[profileId];
  if (!profile) {
    throw new Error(`Unknown bot profile: ${profileId}`);
  }
  return profile;
}

module.exports = {
  getBotProfile,
  profiles,
};
