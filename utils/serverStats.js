const { ChannelType } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const Ticket = require('../models/Ticket');

const MIN_INTERVAL_MS = 5 * 60 * 1000;
const CHECK_INTERVAL_MS = 60 * 1000;
const lastUpdates = new Map();

function getIntervalMs(settings) {
  const minutes = Number(settings?.updateIntervalMinutes) || 10;
  return Math.max(MIN_INTERVAL_MS, minutes * 60 * 1000);
}

function formatChannelName(format, label, count) {
  return String(format || '{label}: {count}')
    .replaceAll('{label}', label)
    .replaceAll('{count}', Number(count || 0).toLocaleString())
    .slice(0, 100);
}

async function getStats(guild) {
  await guild.members.fetch().catch(() => {});

  const members = guild.memberCount || guild.members.cache.size;
  const bots = guild.members.cache.filter(member => member.user.bot).size;
  const humans = Math.max(0, members - bots);
  const channels = guild.channels.cache.filter(channel => channel.type !== ChannelType.GuildCategory).size;
  const roles = guild.roles.cache.filter(role => role.name !== '@everyone').size;
  const boosts = guild.premiumSubscriptionCount || 0;
  const ticketsOpen = await Ticket.countDocuments({ guildId: guild.id, status: 'open' }).catch(() => 0);
  const ticketsTotal = await Ticket.countDocuments({ guildId: guild.id }).catch(() => 0);

  return {
    members,
    humans,
    bots,
    channels,
    roles,
    boosts,
    tickets_open: ticketsOpen,
    tickets_total: ticketsTotal,
  };
}

async function updateServerStatsForGuild(guild, options = {}) {
  const config = await GuildConfig.findOne({ guildId: guild.id });
  const settings = config?.serverStats;

  if (!settings?.enabled || !settings.channels?.length) return;

  const key = guild.id;
  const now = Date.now();
  const intervalMs = getIntervalMs(settings);
  const lastUpdated = lastUpdates.get(key) || 0;

  if (!options.force && now - lastUpdated < intervalMs) return;
  lastUpdates.set(key, now);

  const stats = await getStats(guild);

  for (const item of settings.channels) {
    if (!item.enabled || !item.channelId || !item.type) continue;

    const channel = guild.channels.cache.get(item.channelId);
    if (!channel || typeof channel.setName !== 'function') continue;

    const count = stats[item.type] ?? 0;
    const nextName = formatChannelName(item.format, item.label || item.type, count);
    if (!nextName || channel.name === nextName) continue;

    await channel.setName(nextName, 'T-0 server stats update').catch(error => {
      console.error(`Server stats update failed for ${guild.id}/${item.channelId}:`, error.message);
    });
  }
}

async function updateAllServerStats(client, options = {}) {
  for (const guild of client.guilds.cache.values()) {
    await updateServerStatsForGuild(guild, options);
  }
}

async function startServerStats(client) {
  await updateAllServerStats(client, { force: true });

  setInterval(() => {
    updateAllServerStats(client).catch(error => console.error('Server stats loop failed:', error));
  }, CHECK_INTERVAL_MS);

  console.log('Server stats engine started.');
}

module.exports = { startServerStats, updateServerStatsForGuild, updateAllServerStats };
