const { ChannelType, EmbedBuilder } = require('discord.js');
const SecurityConfig = require('../models/SecurityConfig');

const joinWindows = new Map();
const actionWindows = new Map();

async function getOrCreateSecurityConfig(guildId) {
  let config = await SecurityConfig.findOne({ guildId });
  if (!config) config = await SecurityConfig.create({ guildId });
  return config;
}

async function sendSecurityLog(guild, config, title, description, color = 0xe74c3c, fields = []) {
  if (!config?.logChannelId) return;
  const channel = guild.channels.cache.get(config.logChannelId) || await guild.channels.fetch(config.logChannelId).catch(() => null);
  if (!channel) return;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .addFields(fields)
    .setTimestamp();

  await channel.send({ embeds: [embed] }).catch(() => {});
}

async function setLockdown(guild, enabled, reason, actorId = null) {
  const config = await getOrCreateSecurityConfig(guild.id);

  for (const channel of guild.channels.cache.values()) {
    if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) continue;
    await channel.permissionOverwrites.edit(guild.roles.everyone, {
      SendMessages: enabled ? false : null,
      SendMessagesInThreads: enabled ? false : null,
      CreatePublicThreads: enabled ? false : null,
      CreatePrivateThreads: enabled ? false : null,
    }, { reason: `T-0 security lockdown: ${reason}` }).catch(() => {});
  }

  config.lockdown.active = enabled;
  config.lockdown.reason = enabled ? reason : null;
  config.lockdown.startedBy = enabled ? actorId : null;
  config.lockdown.startedAt = enabled ? new Date() : null;
  await config.save();

  await sendSecurityLog(
    guild,
    config,
    enabled ? '🔒 Server Lockdown Enabled' : '🔓 Server Lockdown Disabled',
    reason || 'No reason provided.',
    enabled ? 0xe74c3c : 0x2ecc71,
    actorId ? [{ name: 'Actor', value: `<@${actorId}>`, inline: true }] : []
  );

  return config;
}

async function handleAntiRaidJoin(member) {
  const config = await getOrCreateSecurityConfig(member.guild.id);
  if (!config.enabled || !config.antiRaid?.enabled) return;

  const now = Date.now();
  const windowMs = Math.max(5, Number(config.antiRaid.windowSeconds) || 30) * 1000;
  const joinLimit = Math.max(2, Number(config.antiRaid.joinLimit) || 6);
  const key = member.guild.id;
  const joins = (joinWindows.get(key) || []).filter(item => now - item.timestamp <= windowMs);
  joins.push({ userId: member.id, timestamp: now });
  joinWindows.set(key, joins);

  if (joins.length < joinLimit) return;

  await sendSecurityLog(
    member.guild,
    config,
    '🚨 Anti-Raid Triggered',
    `${joins.length} members joined within ${Math.round(windowMs / 1000)} seconds.`,
    0xe74c3c,
    [
      { name: 'Newest Member', value: `${member.user.tag} (${member.id})`, inline: false },
      { name: 'Action', value: config.antiRaid.action === 'lockdown' ? 'Lockdown' : 'Log only', inline: true },
    ]
  );

  if (config.antiRaid.action === 'lockdown' && !config.lockdown?.active) {
    await setLockdown(member.guild, true, `Anti-raid: ${joins.length} joins in ${Math.round(windowMs / 1000)}s`, member.client.user.id);
  }
}

function isActionWatched(config, actionType) {
  if (actionType === 'channel_delete') return config.antiNuke?.watchChannels !== false;
  if (actionType === 'role_delete') return config.antiNuke?.watchRoles !== false;
  if (actionType === 'member_ban') return config.antiNuke?.watchBans !== false;
  if (actionType === 'webhook_change') return config.antiNuke?.watchWebhooks !== false;
  return true;
}

async function fetchRecentAuditEntry(guild, auditLogTypes) {
  const cutoff = Date.now() - 8000;
  for (const type of auditLogTypes) {
    const logs = await guild.fetchAuditLogs({ type, limit: 1 }).catch(() => null);
    const entry = logs?.entries?.first();
    if (entry?.executor && entry.createdTimestamp >= cutoff) return entry;
  }
  return null;
}

async function isIgnoredExecutor(guild, config, executorId) {
  if (!executorId) return true;
  if (executorId === guild.ownerId) return true;
  if (executorId === guild.client.user.id) return true;
  if (config.antiNuke?.ignoredUserIds?.includes(executorId)) return true;

  const ignoredRoleIds = config.antiNuke?.ignoredRoleIds || [];
  if (!ignoredRoleIds.length) return false;

  const member = guild.members.cache.get(executorId) || await guild.members.fetch(executorId).catch(() => null);
  if (!member) return false;
  return ignoredRoleIds.some(roleId => member.roles.cache.has(roleId));
}

async function handleDangerousAuditAction(guild, actionType, targetLabel, auditLogTypes) {
  const config = await getOrCreateSecurityConfig(guild.id);
  if (!config.enabled || !config.antiNuke?.enabled || !isActionWatched(config, actionType)) return;

  const entry = await fetchRecentAuditEntry(guild, auditLogTypes);
  const executor = entry?.executor;
  if (!executor || await isIgnoredExecutor(guild, config, executor.id)) return;

  const now = Date.now();
  const windowMs = Math.max(5, Number(config.antiNuke.windowSeconds) || 20) * 1000;
  const maxActions = Math.max(1, Number(config.antiNuke.maxActions) || 3);
  const key = `${guild.id}:${executor.id}`;
  const actions = (actionWindows.get(key) || []).filter(item => now - item.timestamp <= windowMs);
  actions.push({ actionType, targetLabel, timestamp: now });
  actionWindows.set(key, actions);

  await sendSecurityLog(
    guild,
    config,
    '⚠️ Dangerous Admin Action',
    targetLabel,
    0xf1c40f,
    [
      { name: 'Executor', value: `${executor.tag} (${executor.id})`, inline: false },
      { name: 'Recent Actions', value: `${actions.length}/${maxActions}`, inline: true },
      { name: 'Window', value: `${Math.round(windowMs / 1000)}s`, inline: true },
    ]
  );

  if (actions.length < maxActions) return;

  await sendSecurityLog(
    guild,
    config,
    '🚨 Anti-Nuke Triggered',
    `${executor.tag} triggered anti-nuke with ${actions.length} dangerous actions in ${Math.round(windowMs / 1000)} seconds.`,
    0xe74c3c,
    [
      { name: 'Executor', value: `<@${executor.id}> (${executor.id})`, inline: false },
      { name: 'Action', value: config.antiNuke.action === 'lockdown' ? 'Lockdown' : 'Log only', inline: true },
      { name: 'Latest', value: targetLabel.slice(0, 1024), inline: false },
    ]
  );

  if (config.antiNuke.action === 'lockdown' && !config.lockdown?.active) {
    await setLockdown(guild, true, `Anti-nuke: ${executor.tag} triggered ${actions.length} dangerous actions`, guild.client.user.id);
  }
}

module.exports = {
  getOrCreateSecurityConfig,
  handleAntiRaidJoin,
  handleDangerousAuditAction,
  setLockdown,
  sendSecurityLog,
};
