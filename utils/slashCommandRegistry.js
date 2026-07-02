const { REST, Routes } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const { applyCommandControls } = require('./commandControls');

function normalizePayload(commands) {
  return JSON.stringify(commands.map(command => ({
    name: command.name,
    description: command.description,
    options: command.options || [],
    default_member_permissions: command.default_member_permissions || null,
  })));
}

function commandNames(commands) {
  return commands.map(command => command.name).filter(Boolean).sort();
}

async function registerSlashCommands(client, commandsArray, options = {}) {
  const {
    force = false,
    botLabel = 'T-0',
    token = process.env.BOT_TOKEN,
    clientId = process.env.CLIENT_ID,
    guildId = process.env.GUILD_ID,
  } = options;

  if (!token) throw new Error(`[${botLabel}] Missing bot token for slash command registration.`);
  if (!clientId) throw new Error(`[${botLabel}] Missing client ID for slash command registration.`);
  if (!guildId) throw new Error(`[${botLabel}] Missing guild ID for slash command registration.`);

  const rest = new REST({ version: '10' }).setToken(token);
  const guildConfig = await GuildConfig.findOne({ guildId });
  const controlledCommands = applyCommandControls(commandsArray, client, guildConfig);
  const payloadKey = normalizePayload(controlledCommands);

  console.log(`[${botLabel}] Registering ${controlledCommands.length} guild slash commands...`);

  if (controlledCommands.length > 100) {
    const names = commandNames(controlledCommands);
    console.error(`[${botLabel}] Too many commands: ${controlledCommands.length}/100`);
    console.error(`[${botLabel}] Command names: ${names.join(', ')}`);
    throw new Error(`[${botLabel}] Discord command limit exceeded.`);
  }

  if (!force && client.lastSlashCommandPayload === payloadKey) {
    return { changed: false, count: controlledCommands.length };
  }

  await rest.put(
    Routes.applicationGuildCommands(clientId, guildId),
    { body: controlledCommands },
  );

  client.lastSlashCommandPayload = payloadKey;
  return { changed: true, count: controlledCommands.length };
}

function startSlashCommandSync(client, commandsArray, options = {}) {
  setInterval(async () => {
    try {
      const result = await registerSlashCommands(client, commandsArray, options);
      if (result.changed) {
        console.log(`[${options.botLabel || 'T-0'}] Slash commands synced from dashboard! (${result.count} commands)`);
      }
    } catch (err) {
      console.error(`[${options.botLabel || 'T-0'}] Failed to sync slash commands from dashboard:`, err);
    }
  }, 60 * 1000);
}

module.exports = {
  registerSlashCommands,
  startSlashCommandSync,
};
