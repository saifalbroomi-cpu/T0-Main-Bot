const { Events, EmbedBuilder, AuditLogEvent, PermissionsBitField } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const { claimDuplicateShield } = require('../utils/duplicateShield');

const AUDIT_WINDOW_MS = 15000;

async function getConfig(guild) {
  const config = await GuildConfig.findOne({ guildId: guild.id });
  if (!config?.logs?.enabled) return null;
  return config;
}

function logEnabled(config, eventName) {
  return Boolean(config) && config?.logs?.events?.[eventName] !== false;
}

function getChannel(guild, channelId) {
  if (!channelId) return null;
  const channel = guild.channels.cache.get(channelId);
  return channel?.isTextBased() ? channel : null;
}

function trim(value, max = 1024) {
  const text = String(value || 'None');
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function tagUser(user) {
  if (!user) return 'Unknown';
  return `${user.tag || user.username || 'Unknown'} (${user.id || '?'})`;
}

function formatExecutor(entry) {
  return entry?.executor ? `${entry.executor.tag} (${entry.executor.id})` : 'Unknown / Not in audit log';
}

function embedFingerprint(guild, channelId, embed) {
  const data = embed.toJSON();
  const fields = (data.fields || []).map(field => `${field.name}:${field.value}`).join('|');
  return `log:${guild.id}:${channelId}:${data.title}:${fields}`;
}

async function findAuditEntry(guild, type, matcher = () => true) {
  const me = guild.members.me;
  if (!me?.permissions.has(PermissionsBitField.Flags.ViewAuditLog)) return null;

  const logs = await guild.fetchAuditLogs({ type, limit: 6 }).catch(() => null);
  if (!logs) return null;

  const now = Date.now();
  return logs.entries.find(entry => now - entry.createdTimestamp < AUDIT_WINDOW_MS && matcher(entry)) || null;
}

async function sendConfiguredLog(guild, channelId, embed) {
  const channel = getChannel(guild, channelId);
  if (!channel) return;

  const claimed = await claimDuplicateShield(embedFingerprint(guild, channelId, embed));
  if (!claimed) return;

  await channel.send({ embeds: [embed] }).catch(console.error);
}

function baseEmbed(color, title) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setTimestamp();
}

module.exports = [
  {
    name: Events.MessageDelete,
    async execute(message) {
      if (!message.guild || message.author?.bot) return;
      const config = await getConfig(message.guild);
      if (!logEnabled(config, 'messageDelete')) return;

      const audit = await findAuditEntry(
        message.guild,
        AuditLogEvent.MessageDelete,
        entry => entry.target?.id === message.author?.id && entry.extra?.channel?.id === message.channel.id,
      );

      const attachments = message.attachments?.size
        ? message.attachments.map(file => file.url).join('\n')
        : 'None';

      const embed = baseEmbed(0xe74c3c, 'Message Deleted')
        .addFields(
          { name: 'Author', value: tagUser(message.author), inline: true },
          { name: 'Deleted By', value: formatExecutor(audit), inline: true },
          { name: 'Channel', value: `<#${message.channel.id}>`, inline: true },
          { name: 'Content', value: trim(message.content || '*No text content*'), inline: false },
          { name: 'Attachments', value: trim(attachments), inline: false },
        );

      await sendConfiguredLog(message.guild, config.logs.channels.messages, embed);
    },
  },

  {
    name: Events.MessageUpdate,
    async execute(oldMessage, newMessage) {
      if (!oldMessage.guild || oldMessage.author?.bot) return;
      if (oldMessage.partial || newMessage.partial) return;
      if (oldMessage.content === newMessage.content) return;

      const config = await getConfig(oldMessage.guild);
      if (!logEnabled(config, 'messageEdit')) return;

      const embed = baseEmbed(0xf39c12, 'Message Edited')
        .setURL(newMessage.url)
        .addFields(
          { name: 'Author', value: tagUser(oldMessage.author), inline: true },
          { name: 'Channel', value: `<#${oldMessage.channel.id}>`, inline: true },
          { name: 'Jump', value: `[Open Message](${newMessage.url})`, inline: true },
          { name: 'Before', value: trim(oldMessage.content || '*Empty*'), inline: false },
          { name: 'After', value: trim(newMessage.content || '*Empty*'), inline: false },
        );

      await sendConfiguredLog(oldMessage.guild, config.logs.channels.messages, embed);
    },
  },

  {
    name: Events.GuildMemberAdd,
    async execute(member) {
      const config = await getConfig(member.guild);
      if (!logEnabled(config, 'memberJoin')) return;

      const embed = baseEmbed(0x2ecc71, 'Member Joined')
        .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'User', value: tagUser(member.user), inline: true },
          { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
          { name: 'Member Count', value: `${member.guild.memberCount}`, inline: true },
        );

      await sendConfiguredLog(member.guild, config.logs.channels.members, embed);
    },
  },

  {
    name: Events.GuildMemberRemove,
    async execute(member) {
      const config = await getConfig(member.guild);
      if (!logEnabled(config, 'memberLeave')) return;

      const auditKick = await findAuditEntry(
        member.guild,
        AuditLogEvent.MemberKick,
        entry => entry.target?.id === member.id,
      );

      const roles = member.roles.cache
        .filter(role => role.id !== member.guild.id)
        .map(role => role.name)
        .join(', ') || 'None';

      const embed = baseEmbed(auditKick ? 0xe74c3c : 0xe67e22, auditKick ? 'Member Kicked' : 'Member Left')
        .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'User', value: tagUser(member.user), inline: true },
          { name: 'Action By', value: formatExecutor(auditKick), inline: true },
          { name: 'Joined', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true },
          { name: 'Roles', value: trim(roles), inline: false },
        );

      await sendConfiguredLog(member.guild, config.logs.channels.members, embed);
    },
  },

  {
    name: Events.GuildBanAdd,
    async execute(ban) {
      const config = await getConfig(ban.guild);
      if (!logEnabled(config, 'memberBan')) return;

      const audit = await findAuditEntry(ban.guild, AuditLogEvent.MemberBanAdd, entry => entry.target?.id === ban.user.id);
      const embed = baseEmbed(0xe74c3c, 'Member Banned')
        .setThumbnail(ban.user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'User', value: tagUser(ban.user), inline: true },
          { name: 'Banned By', value: formatExecutor(audit), inline: true },
          { name: 'Reason', value: trim(audit?.reason || ban.reason || 'No reason provided'), inline: false },
        );

      await sendConfiguredLog(ban.guild, config.logs.channels.mod || config.logs.channels.members, embed);
    },
  },

  {
    name: Events.GuildBanRemove,
    async execute(ban) {
      const config = await getConfig(ban.guild);
      if (!logEnabled(config, 'memberUnban')) return;

      const audit = await findAuditEntry(ban.guild, AuditLogEvent.MemberBanRemove, entry => entry.target?.id === ban.user.id);
      const embed = baseEmbed(0x2ecc71, 'Member Unbanned')
        .setThumbnail(ban.user.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: 'User', value: tagUser(ban.user), inline: true },
          { name: 'Unbanned By', value: formatExecutor(audit), inline: true },
          { name: 'Reason', value: trim(audit?.reason || 'No reason provided'), inline: false },
        );

      await sendConfiguredLog(ban.guild, config.logs.channels.mod || config.logs.channels.members, embed);
    },
  },

  {
    name: Events.VoiceStateUpdate,
    async execute(oldState, newState) {
      if (newState.member?.user?.bot) return;
      const guild = newState.guild || oldState.guild;
      const config = await getConfig(guild);
      if (!config) return;

      const member = newState.member || oldState.member;
      let embed = null;

      if (!oldState.channel && newState.channel && logEnabled(config, 'voiceJoin')) {
        embed = baseEmbed(0x2ecc71, 'Joined Voice Channel')
          .addFields(
            { name: 'Member', value: tagUser(member.user), inline: true },
            { name: 'Channel', value: `${newState.channel.name}`, inline: true },
          )
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }));
      } else if (oldState.channel && !newState.channel && logEnabled(config, 'voiceLeave')) {
        embed = baseEmbed(0xe74c3c, 'Left Voice Channel')
          .addFields(
            { name: 'Member', value: tagUser(member.user), inline: true },
            { name: 'Channel', value: `${oldState.channel.name}`, inline: true },
          )
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }));
      } else if (oldState.channel && newState.channel && oldState.channel.id !== newState.channel.id && logEnabled(config, 'voiceMove')) {
        embed = baseEmbed(0xf39c12, 'Moved Voice Channel')
          .addFields(
            { name: 'Member', value: tagUser(member.user), inline: true },
            { name: 'From', value: `${oldState.channel.name}`, inline: true },
            { name: 'To', value: `${newState.channel.name}`, inline: true },
          )
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }));
      }

      if (embed) await sendConfiguredLog(guild, config.logs.channels.voice, embed);
    },
  },

  {
    name: Events.GuildMemberUpdate,
    async execute(oldMember, newMember) {
      const config = await getConfig(newMember.guild);
      if (!config) return;

      const addedRoles = newMember.roles.cache.filter(role => !oldMember.roles.cache.has(role.id));
      const removedRoles = oldMember.roles.cache.filter(role => !newMember.roles.cache.has(role.id));

      if ((addedRoles.size || removedRoles.size) && logEnabled(config, 'roleUpdate')) {
        const audit = await findAuditEntry(
          newMember.guild,
          AuditLogEvent.MemberRoleUpdate,
          entry => entry.target?.id === newMember.id,
        );

        const embed = baseEmbed(0x9b59b6, 'Member Roles Updated')
          .setThumbnail(newMember.user.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: 'Member', value: tagUser(newMember.user), inline: true },
            { name: 'Updated By', value: formatExecutor(audit), inline: true },
          );

        if (addedRoles.size) embed.addFields({ name: 'Added', value: trim(addedRoles.map(role => `${role}`).join('\n')), inline: true });
        if (removedRoles.size) embed.addFields({ name: 'Removed', value: trim(removedRoles.map(role => `${role}`).join('\n')), inline: true });

        await sendConfiguredLog(newMember.guild, config.logs.channels.roles, embed);
      }

      if (oldMember.communicationDisabledUntilTimestamp !== newMember.communicationDisabledUntilTimestamp && logEnabled(config, 'memberTimeout')) {
        const audit = await findAuditEntry(
          newMember.guild,
          AuditLogEvent.MemberUpdate,
          entry => entry.target?.id === newMember.id,
        );
        const timedOut = Boolean(newMember.communicationDisabledUntilTimestamp);
        const embed = baseEmbed(timedOut ? 0xe67e22 : 0x2ecc71, timedOut ? 'Member Timed Out' : 'Member Timeout Removed')
          .addFields(
            { name: 'Member', value: tagUser(newMember.user), inline: true },
            { name: 'Updated By', value: formatExecutor(audit), inline: true },
            { name: 'Until', value: timedOut ? `<t:${Math.floor(newMember.communicationDisabledUntilTimestamp / 1000)}:F>` : 'Removed', inline: true },
            { name: 'Reason', value: trim(audit?.reason || 'No reason provided'), inline: false },
          );

        await sendConfiguredLog(newMember.guild, config.logs.channels.mod, embed);
      }
    },
  },

  {
    name: Events.RoleCreate,
    async execute(role) {
      const config = await getConfig(role.guild);
      if (!logEnabled(config, 'roleCreate')) return;
      const audit = await findAuditEntry(role.guild, AuditLogEvent.RoleCreate, entry => entry.target?.id === role.id);
      const embed = baseEmbed(0x2ecc71, 'Role Created')
        .addFields(
          { name: 'Role', value: `${role} (${role.id})`, inline: true },
          { name: 'Created By', value: formatExecutor(audit), inline: true },
        );
      await sendConfiguredLog(role.guild, config.logs.channels.roles, embed);
    },
  },

  {
    name: Events.RoleDelete,
    async execute(role) {
      const config = await getConfig(role.guild);
      if (!logEnabled(config, 'roleDelete')) return;
      const audit = await findAuditEntry(role.guild, AuditLogEvent.RoleDelete, entry => entry.target?.id === role.id);
      const embed = baseEmbed(0xe74c3c, 'Role Deleted')
        .addFields(
          { name: 'Role', value: `${role.name} (${role.id})`, inline: true },
          { name: 'Deleted By', value: formatExecutor(audit), inline: true },
        );
      await sendConfiguredLog(role.guild, config.logs.channels.roles, embed);
    },
  },

  {
    name: Events.RoleUpdate,
    async execute(oldRole, newRole) {
      const config = await getConfig(newRole.guild);
      if (!logEnabled(config, 'roleConfigUpdate')) return;

      const changes = [];
      if (oldRole.name !== newRole.name) changes.push(`Name: ${oldRole.name} -> ${newRole.name}`);
      if (oldRole.color !== newRole.color) changes.push(`Color: ${oldRole.hexColor} -> ${newRole.hexColor}`);
      if (oldRole.hoist !== newRole.hoist) changes.push(`Hoisted: ${oldRole.hoist} -> ${newRole.hoist}`);
      if (oldRole.mentionable !== newRole.mentionable) changes.push(`Mentionable: ${oldRole.mentionable} -> ${newRole.mentionable}`);
      if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) changes.push('Permissions changed');
      if (!changes.length) return;

      const audit = await findAuditEntry(newRole.guild, AuditLogEvent.RoleUpdate, entry => entry.target?.id === newRole.id);
      const embed = baseEmbed(0xf39c12, 'Role Updated')
        .addFields(
          { name: 'Role', value: `${newRole} (${newRole.id})`, inline: true },
          { name: 'Updated By', value: formatExecutor(audit), inline: true },
          { name: 'Changes', value: trim(changes.join('\n')), inline: false },
        );
      await sendConfiguredLog(newRole.guild, config.logs.channels.roles, embed);
    },
  },

  {
    name: Events.ChannelCreate,
    async execute(channelObj) {
      if (!channelObj.guild) return;
      const config = await getConfig(channelObj.guild);
      if (!logEnabled(config, 'channelCreate')) return;
      const audit = await findAuditEntry(channelObj.guild, AuditLogEvent.ChannelCreate, entry => entry.target?.id === channelObj.id);
      const embed = baseEmbed(0x2ecc71, 'Channel Created')
        .addFields(
          { name: 'Channel', value: `${channelObj} (${channelObj.id})`, inline: true },
          { name: 'Created By', value: formatExecutor(audit), inline: true },
          { name: 'Type', value: String(channelObj.type), inline: true },
        );
      await sendConfiguredLog(channelObj.guild, config.logs.channels.channels, embed);
    },
  },

  {
    name: Events.ChannelDelete,
    async execute(channelObj) {
      if (!channelObj.guild) return;
      const config = await getConfig(channelObj.guild);
      if (!logEnabled(config, 'channelDelete')) return;
      const audit = await findAuditEntry(channelObj.guild, AuditLogEvent.ChannelDelete, entry => entry.target?.id === channelObj.id);
      const embed = baseEmbed(0xe74c3c, 'Channel Deleted')
        .addFields(
          { name: 'Channel', value: `${channelObj.name} (${channelObj.id})`, inline: true },
          { name: 'Deleted By', value: formatExecutor(audit), inline: true },
          { name: 'Type', value: String(channelObj.type), inline: true },
        );
      await sendConfiguredLog(channelObj.guild, config.logs.channels.channels, embed);
    },
  },

  {
    name: Events.ChannelUpdate,
    async execute(oldChannel, newChannel) {
      if (!oldChannel.guild) return;
      const config = await getConfig(oldChannel.guild);
      if (!logEnabled(config, 'channelUpdate')) return;

      const changes = [];
      if (oldChannel.name !== newChannel.name) changes.push(`Name: ${oldChannel.name} -> ${newChannel.name}`);
      if (oldChannel.topic !== newChannel.topic) changes.push(`Topic: ${oldChannel.topic || 'None'} -> ${newChannel.topic || 'None'}`);
      if (oldChannel.nsfw !== newChannel.nsfw) changes.push(`NSFW: ${oldChannel.nsfw} -> ${newChannel.nsfw}`);
      if (oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser) changes.push(`Slowmode: ${oldChannel.rateLimitPerUser || 0}s -> ${newChannel.rateLimitPerUser || 0}s`);
      if (oldChannel.parentId !== newChannel.parentId) changes.push('Category changed');
      if (!changes.length) return;

      const audit = await findAuditEntry(newChannel.guild, AuditLogEvent.ChannelUpdate, entry => entry.target?.id === newChannel.id);
      const embed = baseEmbed(0x3498db, 'Channel Updated')
        .addFields(
          { name: 'Channel', value: `${newChannel} (${newChannel.id})`, inline: true },
          { name: 'Updated By', value: formatExecutor(audit), inline: true },
          { name: 'Changes', value: trim(changes.join('\n')), inline: false },
        );

      await sendConfiguredLog(oldChannel.guild, config.logs.channels.channels, embed);
    },
  },
];
