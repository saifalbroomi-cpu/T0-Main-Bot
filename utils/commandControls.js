const GuildConfig = require('../models/GuildConfig');

function normalizeCommandName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^\//, '')
    .replace(/[^a-z0-9_-]/g, '');
}

function getControls(config) {
  return config?.commandControls || { disabled: [], shortcuts: [] };
}

function getDisabledSet(config) {
  return new Set((getControls(config).disabled || []).map(normalizeCommandName).filter(Boolean));
}

function getShortcutMap(config) {
  const map = new Map();

  for (const item of getControls(config).shortcuts || []) {
    const command = normalizeCommandName(item.command);
    const shortcut = normalizeCommandName(item.shortcut);
    if (command && shortcut && command !== shortcut) {
      map.set(shortcut, command);
    }
  }

  return map;
}

async function getGuildConfig(guildId) {
  if (!guildId) return null;
  return GuildConfig.findOne({ guildId });
}

async function isCommandDisabled(guildId, commandName) {
  const config = await getGuildConfig(guildId);
  const disabled = getDisabledSet(config);
  const shortcuts = getShortcutMap(config);
  const command = normalizeCommandName(commandName);
  const baseCommand = shortcuts.get(command) || command;

  return disabled.has(command) || disabled.has(baseCommand);
}

function dedupeCommands(commandsArray) {
  const seen = new Set();
  const deduped = [];

  for (const command of commandsArray) {
    const name = normalizeCommandName(command?.name);
    if (!name) continue;
    if (seen.has(name)) {
      console.warn(`Skipping duplicate command JSON /${name} before Discord registration.`);
      continue;
    }
    seen.add(name);
    deduped.push(command);
  }

  return deduped;
}

function applyCommandControls(commandsArray, client, config) {
  const disabled = getDisabledSet(config);
  const shortcuts = getShortcutMap(config);
  const uniqueCommands = dedupeCommands(commandsArray);
  const commandJsonByName = new Map(uniqueCommands.map(command => [command.name, command]));
  const finalCommands = uniqueCommands.filter(command => !disabled.has(command.name));
  const usedNames = new Set(finalCommands.map(command => command.name));

  for (const [shortcut, baseCommandName] of shortcuts) {
    if (disabled.has(shortcut) || disabled.has(baseCommandName)) continue;
    if (usedNames.has(shortcut)) {
      console.warn(`Skipping dashboard shortcut /${shortcut}; that command name already exists.`);
      continue;
    }

    const baseJson = commandJsonByName.get(baseCommandName);
    const baseCommand = client.commands.get(baseCommandName);
    if (!baseJson || !baseCommand) continue;

    const shortcutJson = JSON.parse(JSON.stringify(baseJson));
    shortcutJson.name = shortcut;
    shortcutJson.description = `Shortcut for /${baseCommandName}`;

    finalCommands.push(shortcutJson);
    client.commands.set(shortcut, baseCommand);
    usedNames.add(shortcut);
  }

  return dedupeCommands(finalCommands);
}

module.exports = {
  applyCommandControls,
  isCommandDisabled,
};