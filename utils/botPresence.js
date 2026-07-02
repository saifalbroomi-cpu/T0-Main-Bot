const { ActivityType } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');

const DEFAULT_PRESENCE = {
  enabled: true,
  status: 'online',
  activityType: 'Watching',
  text: 'your server 👀',
};

const ACTIVITY_TYPES = {
  Playing: ActivityType.Playing,
  Watching: ActivityType.Watching,
  Listening: ActivityType.Listening,
  Competing: ActivityType.Competing,
};

function cleanPresence(raw = {}) {
  const activityType = ACTIVITY_TYPES[raw.activityType] ? raw.activityType : DEFAULT_PRESENCE.activityType;
  const status = ['online', 'idle', 'dnd', 'invisible'].includes(raw.status) ? raw.status : DEFAULT_PRESENCE.status;
  const text = String(raw.text || DEFAULT_PRESENCE.text).trim().slice(0, 128) || DEFAULT_PRESENCE.text;
  return { enabled: raw.enabled !== false, status, activityType, text };
}

async function applyBotPresence(client) {
  const config = await GuildConfig.findOne({ guildId: process.env.GUILD_ID }).catch(() => null);
  const profileId = client.botProfile?.id || 'main';
  const profilePresence = config?.botPresenceProfiles?.[profileId];
  const presence = cleanPresence(profilePresence || config?.botPresence || DEFAULT_PRESENCE);

  if (!presence.enabled) {
    client.user.setPresence({ status: 'online', activities: [] });
    return presence;
  }

  client.user.setPresence({
    status: presence.status,
    activities: [{ name: presence.text, type: ACTIVITY_TYPES[presence.activityType] }],
  });

  return presence;
}

async function startBotPresence(client) {
  await applyBotPresence(client).catch(error => console.error('Failed to apply bot presence:', error));
  setInterval(() => {
    applyBotPresence(client).catch(error => console.error('Failed to refresh bot presence:', error));
  }, 60 * 1000);
}

module.exports = { applyBotPresence, startBotPresence, cleanPresence, DEFAULT_PRESENCE };
