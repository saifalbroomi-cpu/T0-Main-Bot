const { Events, EmbedBuilder } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const User = require('../models/User');
const { updateStats } = require('../utils/achievementManager');
const { runPrefixCustomCommand } = require('../utils/customCommandRunner');
const { handleCountingMessage } = require('../utils/countingManager');
const { handleAfkMessage } = require('../utils/afkManager');

const DEFAULT_XP_SETTINGS = {
  enabled: true,
  minXp: 15,
  maxXp: 25,
  cooldownSeconds: 60,
  levelUpChannelId: null,
  announceLevelUps: true,
};

function getXpForLevel(level) {
  return level * 100 + 100;
}

function getLevelFromXp(xp) {
  let level = 0;
  let totalXp = 0;
  while (totalXp + getXpForLevel(level) <= xp) {
    totalXp += getXpForLevel(level);
    level++;
  }
  return level;
}

function fillPlaceholders(text, message) {
  return String(text || '')
    .replaceAll('{user}', `${message.author}`)
    .replaceAll('{username}', message.author.username)
    .replaceAll('{server}', message.guild.name)
    .replaceAll('{channel}', `${message.channel}`);
}

function matchesResponder(content, responder) {
  const trigger = String(responder.trigger || '').trim().toLowerCase();
  if (!trigger) return false;

  const normalized = content.toLowerCase();
  if (responder.matchMode === 'exact') return normalized === trigger;
  if (responder.matchMode === 'startsWith') return normalized.startsWith(trigger);
  return normalized.includes(trigger);
}

async function runAutoResponders(message, config) {
  const autoResponders = config?.autoResponders;
  if (!autoResponders?.enabled || !autoResponders.responses?.length) return;

  for (const responder of autoResponders.responses) {
    if (!responder.enabled) continue;

    const allowedChannels = responder.channelIds || [];
    const ignoredChannels = responder.ignoredChannelIds || [];

    if (allowedChannels.length && !allowedChannels.includes(message.channel.id)) continue;
    if (ignoredChannels.includes(message.channel.id)) continue;
    if (!matchesResponder(message.content, responder)) continue;

    const response = fillPlaceholders(responder.response, message).slice(0, 2000);
    if (!response) return;

    if (responder.sendAsDm) {
      await message.author.send(response).catch(() => message.reply('I tried to DM you, but your DMs are closed.'));
    } else {
      await message.reply(response);
    }

    if (responder.deleteTrigger) {
      await message.delete().catch(() => {});
    }

    return;
  }
}

function mergeXpSettings(config) {
  return {
    ...DEFAULT_XP_SETTINGS,
    ...(config?.xpSettings || {}),
  };
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    if (message.author.bot || !message.guild) return;

    try {
      await handleAfkMessage(message);

      const countingHandled = await handleCountingMessage(message);
      if (countingHandled) return;

      const customCommandRan = await runPrefixCustomCommand(message);
      if (customCommandRan) return;

      const config = await GuildConfig.findOne({ guildId: message.guild.id });
      await runAutoResponders(message, config);
      await updateStats(message.guild, message.author.id, { inc: { messages: 1 } }, message.channel);

      const xpSettings = mergeXpSettings(config);
      if (!xpSettings.enabled) return;

      const now = Date.now();
      const minXp = Math.max(0, Number(xpSettings.minXp) || DEFAULT_XP_SETTINGS.minXp);
      const maxXp = Math.max(minXp, Number(xpSettings.maxXp) || DEFAULT_XP_SETTINGS.maxXp);
      const xpGain = Math.floor(Math.random() * (maxXp - minXp + 1)) + minXp;

      let user = await User.findOne({ userId: message.author.id, guildId: message.guild.id });

      if (!user) {
        user = new User({
          userId: message.author.id,
          guildId: message.guild.id,
          xp: 0,
          totalXp: 0,
          level: 0,
          lastMessage: new Date(0),
        });
      }

      const cooldownMs = Math.max(0, Number(xpSettings.cooldownSeconds) || DEFAULT_XP_SETTINGS.cooldownSeconds) * 1000;
      if (now - user.lastMessage.getTime() < cooldownMs) return;

      user.xp += xpGain;
      user.totalXp += xpGain;
      user.lastMessage = new Date();

      const newLevel = getLevelFromXp(user.totalXp);

      if (newLevel > user.level) {
        user.level = newLevel;
        await updateStats(message.guild, message.author.id, { max: { highestLevel: newLevel } }, message.channel);

        if (xpSettings.announceLevelUps) {
          const embed = new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle('🎉 Level Up!')
            .setDescription(`${message.author} just reached **Level ${newLevel}**!`)
            .setThumbnail(message.author.displayAvatarURL({ size: 256 }))
            .addFields(
              { name: '📊 New Level', value: `${newLevel}`, inline: true },
              { name: '⭐ Total XP', value: `${user.totalXp}`, inline: true },
            )
            .setTimestamp();

          const levelUpChannelId = xpSettings.levelUpChannelId || process.env.LEVELUP_CHANNEL_ID;
          if (levelUpChannelId) {
            const levelUpChannel = message.guild.channels.cache.get(levelUpChannelId);
            if (levelUpChannel) {
              levelUpChannel.send({ embeds: [embed] });
            } else {
              message.channel.send({ embeds: [embed] });
            }
          } else {
            message.channel.send({ embeds: [embed] });
          }
        }
      }

      await user.save();
    } catch (err) {
      console.error('Message create error:', err);
    }
  },
};
