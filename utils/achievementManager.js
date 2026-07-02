const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const UserStats = require('../models/UserStats');
const AchievementRole = require('../models/AchievementRole');
const UserAchievementRole = require('../models/UserAchievementRole');
const Economy = require('../models/Economy');

const TYPE_LABELS = {
  level: 'Level',
  economy: 'Economy',
  chat: 'Chatting',
  gambling: 'Gambling',
  investing: 'Investing',
  voice: 'Voice Chat',
  tickets_opened: 'Tickets Opened',
  tickets_helped: 'Tickets Helped',
};

function getStatValue(stats, type) {
  if (type === 'level') return stats.highestLevel;
  if (type === 'economy') return stats.highestBalance;
  if (type === 'chat') return stats.messages;
  if (type === 'gambling') return stats.gamblingPlays;
  if (type === 'investing') return stats.investingTrades;
  if (type === 'voice') return stats.voiceMinutes;
  if (type === 'tickets_opened') return stats.ticketsOpened;
  if (type === 'tickets_helped') return stats.ticketsHelped;
  return 0;
}

async function getOrCreateStats(userId, guildId) {
  let stats = await UserStats.findOne({ userId, guildId });
  if (!stats) {
    stats = new UserStats({ userId, guildId });
    await stats.save();
  }
  return stats;
}

async function updateStats(guild, userId, changes = {}, channel = null) {
  const stats = await getOrCreateStats(userId, guild.id);

  if (changes.inc) {
    for (const [key, amount] of Object.entries(changes.inc)) {
      stats[key] = (stats[key] || 0) + amount;
    }
  }

  if (changes.max) {
    for (const [key, value] of Object.entries(changes.max)) {
      stats[key] = Math.max(stats[key] || 0, value || 0);
    }
  }

  await stats.save();
  await checkAchievementRoles(guild, userId, stats, channel);
  return stats;
}

async function syncEconomyStats(guild, userId, channel = null) {
  const economy = await Economy.findOne({ userId, guildId: guild.id });
  if (!economy) return null;

  const netWorth = (economy.balance || 0) + (economy.bank || 0);
  return updateStats(guild, userId, { max: { highestBalance: netWorth } }, channel);
}

async function checkAchievementRoles(guild, userId, stats, channel = null) {
  const configs = await AchievementRole.find({ guildId: guild.id }).sort({ requirement: 1 });
  if (!configs.length) return [];

  const member = await guild.members.fetch(userId).catch(() => null);
  const botMember = guild.members.me || await guild.members.fetchMe().catch(() => null);
  if (!member || !botMember) return [];

  const awarded = [];

  for (const config of configs) {
    const value = getStatValue(stats, config.type);
    if (value < config.requirement) continue;

    const existing = await UserAchievementRole.findOne({
      userId,
      guildId: guild.id,
      achievementRoleId: config._id,
    });
    if (existing) continue;

    const role = guild.roles.cache.get(config.roleId) || await guild.roles.fetch(config.roleId).catch(() => null);
    if (!role) continue;

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) continue;
    if (role.managed || role.position >= botMember.roles.highest.position) continue;

    if (!member.roles.cache.has(role.id)) {
      await member.roles.add(role).catch(() => null);
    }

    await UserAchievementRole.create({
      userId,
      guildId: guild.id,
      achievementRoleId: config._id,
      roleId: role.id,
    }).catch(() => null);

    awarded.push(config);

    if (channel?.send) {
      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('Achievement Role Unlocked!')
        .setDescription(`${member} earned ${role}`)
        .addFields(
          { name: 'Achievement', value: config.name, inline: true },
          { name: 'Category', value: TYPE_LABELS[config.type] || config.type, inline: true },
          { name: 'Progress', value: `${value.toLocaleString()} / ${config.requirement.toLocaleString()}`, inline: true },
        )
        .setTimestamp();

      await channel.send({ embeds: [embed] }).catch(() => null);
    }
  }

  return awarded;
}

module.exports = {
  TYPE_LABELS,
  getStatValue,
  getOrCreateStats,
  updateStats,
  syncEconomyStats,
  checkAchievementRoles,
};
