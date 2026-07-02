const { Events, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const Warning = require('../models/Warning');

// Spam tracking map
const spamMap = new Map();

async function warnUser(member, reason, auto = true) {
  const warning = new Warning({
    userId: member.id,
    guildId: member.guild.id,
    moderatorId: member.client.user.id,
    reason,
    automod: auto,
  });
  await warning.save();
  return await Warning.countDocuments({ userId: member.id, guildId: member.guild.id });
}

async function punish(member, config, reason) {
  const { type, duration, warnThreshold } = config.automod.punishment;
  const warnCount = await warnUser(member, reason);

  // DM the user
  const dmEmbed = new EmbedBuilder()
    .setColor(0xe74c3c)
    .setTitle('⚠️ AutoMod Action')
    .setDescription(`You have been flagged in **${member.guild.name}**`)
    .addFields(
      { name: '📋 Reason', value: reason, inline: true },
      { name: '⚠️ Warnings', value: `${warnCount}`, inline: true },
    )
    .setTimestamp();

  await member.user.send({ embeds: [dmEmbed] }).catch(() => {});

  // Apply punishment if warn threshold reached
  if (warnCount >= warnThreshold) {
    try {
      if (type === 'timeout') {
        await member.timeout(duration, `AutoMod: ${reason}`);
      } else if (type === 'kick') {
        await member.kick(`AutoMod: ${reason}`);
      } else if (type === 'ban') {
        await member.ban({ reason: `AutoMod: ${reason}` });
      }
    } catch (err) {
      console.error('AutoMod punishment error:', err);
    }
  }

  return warnCount;
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    if (!message.guild || message.author.bot) return;
    if (!message.member) return;

    try {
      const config = await GuildConfig.findOne({ guildId: message.guild.id });
      if (!config || !config.automod.enabled) return;

      const { automod } = config;
      const member = message.member;

      // Check ignored roles
      if (automod.ignoredRoles?.some(r => member.roles.cache.has(r))) return;

      // Check ignored channels
      if (automod.ignoredChannels?.includes(message.channel.id)) return;

      // Check if member has manage messages permission (mods are exempt)
      if (member.permissions.has(PermissionFlagsBits.ManageMessages)) return;

      // Anti Spam
      if (automod.antiSpam?.enabled) {
        const key = `${message.guild.id}-${message.author.id}`;
        const now = Date.now();
        const interval = (automod.antiSpam.interval || 5) * 1000;
        const maxMessages = automod.antiSpam.maxMessages || 5;

        if (!spamMap.has(key)) {
          spamMap.set(key, { count: 1, firstMessage: now });
        } else {
          const data = spamMap.get(key);
          if (now - data.firstMessage < interval) {
            data.count++;
            if (data.count >= maxMessages) {
              await message.delete().catch(() => {});
              await punish(member, config, 'Spamming messages');
              spamMap.delete(key);

              const warn = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setDescription(`⚠️ ${message.author} slow down! You are sending messages too fast.`);
              const msg = await message.channel.send({ embeds: [warn] });
              setTimeout(() => msg.delete().catch(() => {}), 5000);
              return;
            }
          } else {
            spamMap.set(key, { count: 1, firstMessage: now });
          }
        }
      }

      // Anti Invite Links
      if (automod.antiInvite) {
        const inviteRegex = /(discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[a-zA-Z0-9]+/gi;
        if (inviteRegex.test(message.content)) {
          await message.delete().catch(() => {});
          await punish(member, config, 'Posting Discord invite links');
          const warn = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setDescription(`⚠️ ${message.author} Discord invite links are not allowed!`);
          const msg = await message.channel.send({ embeds: [warn] });
          setTimeout(() => msg.delete().catch(() => {}), 5000);
          return;
        }
      }

      // Anti Links
      if (automod.antiLink) {
        const linkRegex = /https?:\/\/[^\s]+/gi;
        const discordRegex = /(discord\.gg|discord\.com)/gi;
        if (linkRegex.test(message.content) && !discordRegex.test(message.content)) {
          await message.delete().catch(() => {});
          await punish(member, config, 'Posting links');
          const warn = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setDescription(`⚠️ ${message.author} links are not allowed in this server!`);
          const msg = await message.channel.send({ embeds: [warn] });
          setTimeout(() => msg.delete().catch(() => {}), 5000);
          return;
        }
      }

      // Anti Mass Mentions
      if (automod.antiMassMention?.enabled) {
        const maxMentions = automod.antiMassMention.maxMentions || 5;
        const mentions = message.mentions.users.size + message.mentions.roles.size;
        if (mentions >= maxMentions) {
          await message.delete().catch(() => {});
          await punish(member, config, 'Mass mentioning users/roles');
          const warn = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setDescription(`⚠️ ${message.author} mass mentions are not allowed!`);
          const msg = await message.channel.send({ embeds: [warn] });
          setTimeout(() => msg.delete().catch(() => {}), 5000);
          return;
        }
      }

      // Bad Words Filter
      if (automod.badWords?.enabled && automod.badWords.words?.length > 0) {
        const content = message.content.toLowerCase();
        const foundWord = automod.badWords.words.find(word =>
          content.includes(word.toLowerCase())
        );
        if (foundWord) {
          await message.delete().catch(() => {});
          await punish(member, config, 'Using prohibited words');
          const warn = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setDescription(`⚠️ ${message.author} your message contained a prohibited word!`);
          const msg = await message.channel.send({ embeds: [warn] });
          setTimeout(() => msg.delete().catch(() => {}), 5000);
          return;
        }
      }

    } catch (err) {
      console.error('AutoMod error:', err);
    }
  },
};
