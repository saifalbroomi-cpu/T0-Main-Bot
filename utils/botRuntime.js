const { Client, GatewayIntentBits, Collection, Events } = require('discord.js');
const path = require('path');
const { connectDatabase } = require('./database');
const { sendBotStatus, setupShutdownStatusLogs } = require('./botStatusLogger');
const { registerSlashCommands, startSlashCommandSync } = require('./slashCommandRegistry');
const { getBotProfile } = require('../config/botSplit');

require('dotenv').config();

const ROOT_DIR = path.join(__dirname, '..');

function createClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.GuildInvites,
    ],
  });
}

function getProfileEnv(profile) {
  const token = process.env[profile.tokenEnv] || process.env[profile.legacyTokenEnv];
  const clientId = process.env[profile.clientIdEnv] || process.env[profile.legacyClientIdEnv];
  const guildId = process.env.GUILD_ID;

  if (!token) throw new Error(`[${profile.label}] Missing ${profile.tokenEnv}.`);
  if (!clientId) throw new Error(`[${profile.label}] Missing ${profile.clientIdEnv}.`);
  if (!guildId) throw new Error(`[${profile.label}] Missing GUILD_ID.`);

  return { token, clientId, guildId };
}

function shouldLoadCommand(profile, command) {
  const name = command?.data?.name;
  if (!name) return false;
  return !profile.excludedCommandNames?.has(name);
}

function registerCommand(client, commandsArray, commandSources, command, source, profile) {
  if (!command?.data || !command?.execute) return;
  if (!shouldLoadCommand(profile, command)) return;

  const name = command.data.name;
  if (commandSources.has(name)) {
    console.warn(`[${profile.label}] Skipping duplicate slash command /${name} from ${source}; already loaded from ${commandSources.get(name)}`);
    return;
  }

  client.commands.set(name, command);
  commandsArray.push(command.data.toJSON());
  commandSources.set(name, source);
}

function loadCommands(client, profile) {
  const commandsArray = [];
  const commandSources = new Map();

  for (const commandFile of profile.commandFiles) {
    const sourcePath = path.join(ROOT_DIR, commandFile);
    const command = require(sourcePath);

    if (Array.isArray(command)) {
      for (const cmd of command) {
        registerCommand(client, commandsArray, commandSources, cmd, commandFile, profile);
      }
    } else {
      registerCommand(client, commandsArray, commandSources, command, commandFile, profile);
    }
  }

  return { commandsArray, commandSources };
}

function loadEvents(client, profile) {
  for (const eventFile of profile.eventFiles) {
    const event = require(path.join(ROOT_DIR, eventFile));
    if (Array.isArray(event)) {
      for (const e of event) {
        client.on(e.name, (...args) => e.execute(...args, client));
      }
    } else if (event.once) {
      client.once(event.name, (...args) => event.execute(...args, client));
    } else {
      client.on(event.name, (...args) => event.execute(...args, client));
    }
  }
}

async function startEngines(client, profile) {
  const engines = profile.engines || {};

  if (engines.presence) {
    const { startBotPresence } = require('./botPresence');
    await startBotPresence(client);
  }

  if (engines.statusLogs) {
    setupShutdownStatusLogs(client);
  }

  // MAIN owns the economy-facing stock engine and live stock market panels.
  if (engines.stockMarket) {
    const { startStockMarket } = require('./stockEngine');
    await startStockMarket(client);
  }

  // Admin owns server management/stat counters so MAIN does not duplicate them.
  if (engines.serverStats) {
    const { startServerStats } = require('./serverStats');
    await startServerStats(client);
  }

  // Admin owns invite cache because member join/leave security logging also lives there.
  if (engines.inviteTracker) {
    const { startInviteTracker } = require('./inviteTracker');
    await startInviteTracker(client);
  }
}

async function startBot(profileId) {
  const profile = getBotProfile(profileId);
  const env = getProfileEnv(profile);
  const client = createClient();

  client.botProfile = profile;
  client.commands = new Collection();
  client.cooldowns = new Collection();
  client.musicQueues = new Map();

  const { commandsArray } = loadCommands(client, profile);
  loadEvents(client, profile);

  client.once(Events.ClientReady, async () => {
    console.log(`[${profile.label}] Logged in as ${client.user.tag}`);
    await startEngines(client, profile);

    await sendBotStatus(client, 'online', `${profile.label} started successfully.`);

    try {
      const result = await registerSlashCommands(client, commandsArray, {
        force: true,
        botLabel: profile.label,
        token: env.token,
        clientId: env.clientId,
        guildId: env.guildId,
      });
      console.log(`[${profile.label}] Slash commands registered. (${result.count} commands)`);
      startSlashCommandSync(client, commandsArray, {
        botLabel: profile.label,
        token: env.token,
        clientId: env.clientId,
        guildId: env.guildId,
      });
    } catch (err) {
      console.error(`[${profile.label}] Failed to register commands:`, err);
    }
  });

  await connectDatabase();
  await client.login(env.token);
  return client;
}

module.exports = {
  startBot,
};
