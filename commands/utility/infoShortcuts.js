const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');

function trim(value, max = 1024) {
  const text = String(value || 'None');
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || !parts.length) parts.push(`${minutes}m`);
  return parts.join(' ');
}

function channelTypeName(type) {
  const names = {
    [ChannelType.GuildText]: 'Text',
    [ChannelType.GuildVoice]: 'Voice',
    [ChannelType.GuildCategory]: 'Category',
    [ChannelType.GuildAnnouncement]: 'Announcement',
    [ChannelType.AnnouncementThread]: 'Announcement Thread',
    [ChannelType.PublicThread]: 'Public Thread',
    [ChannelType.PrivateThread]: 'Private Thread',
    [ChannelType.GuildStageVoice]: 'Stage',
    [ChannelType.GuildForum]: 'Forum',
    [ChannelType.GuildMedia]: 'Media',
  };
  return names[type] || `Type ${type}`;
}

async function sendUserInfo(interaction) {
  const targetUser = interaction.options.getUser('user') || interaction.user;
  const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
  const roles = member
    ? member.roles.cache
      .filter(role => role.id !== interaction.guild.id)
      .sort((a, b) => b.position - a.position)
      .map(role => `${role}`)
      .join(' ')
    : 'Not in this server';

  const embed = new EmbedBuilder()
    .setColor(member?.displayColor || 0x5865f2)
    .setTitle(`User Info - ${targetUser.tag}`)
    .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'User', value: `${targetUser}`, inline: true },
      { name: 'ID', value: targetUser.id, inline: true },
      { name: 'Bot', value: targetUser.bot ? 'Yes' : 'No', inline: true },
      { name: 'Account Created', value: `<t:${Math.floor(targetUser.createdTimestamp / 1000)}:F>`, inline: true },
      { name: 'Joined Server', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F>` : 'Not in server', inline: true },
      { name: 'Top Role', value: member ? `${member.roles.highest}` : 'None', inline: true },
      { name: `Roles (${member ? Math.max(member.roles.cache.size - 1, 0) : 0})`, value: trim(roles), inline: false },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function sendServerInfo(interaction) {
  const guild = interaction.guild;
  await guild.members.fetch().catch(() => null);

  const channels = guild.channels.cache;
  const members = guild.members.cache;
  const humans = members.filter(member => !member.user.bot).size || guild.memberCount;
  const bots = members.filter(member => member.user.bot).size;

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`Server Info - ${guild.name}`)
    .setThumbnail(guild.iconURL({ size: 256 }))
    .addFields(
      { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true },
      { name: 'Server ID', value: guild.id, inline: true },
      { name: 'Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:F>`, inline: true },
      { name: 'Members', value: `${guild.memberCount} total\n${humans} humans\n${bots} bots`, inline: true },
      { name: 'Channels', value: `${channels.size} total\n${channels.filter(ch => ch.type === ChannelType.GuildText).size} text\n${channels.filter(ch => ch.type === ChannelType.GuildVoice).size} voice`, inline: true },
      { name: 'Server Boosts', value: `Level ${guild.premiumTier}\n${guild.premiumSubscriptionCount || 0} boosts`, inline: true },
      { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
      { name: 'Emojis', value: `${guild.emojis.cache.size}`, inline: true },
      { name: 'Verification', value: String(guild.verificationLevel), inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function sendAvatar(interaction) {
  const targetUser = interaction.options.getUser('user') || interaction.user;
  const avatar = targetUser.displayAvatarURL({ size: 1024, extension: 'png' });

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${targetUser.username}'s Avatar`)
    .setImage(avatar)
    .addFields({ name: 'Links', value: `[PNG](${targetUser.displayAvatarURL({ size: 1024, extension: 'png' })}) | [JPG](${targetUser.displayAvatarURL({ size: 1024, extension: 'jpg' })}) | [WEBP](${targetUser.displayAvatarURL({ size: 1024, extension: 'webp' })})` })
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function sendRoleInfo(interaction) {
  const role = interaction.options.getRole('role');
  const permissions = role.permissions.toArray();

  const embed = new EmbedBuilder()
    .setColor(role.color || 0x5865f2)
    .setTitle(`Role Info - ${role.name}`)
    .addFields(
      { name: 'Role', value: `${role}`, inline: true },
      { name: 'ID', value: role.id, inline: true },
      { name: 'Members', value: `${role.members.size}`, inline: true },
      { name: 'Color', value: role.hexColor, inline: true },
      { name: 'Position', value: `${role.position}`, inline: true },
      { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
      { name: 'Created', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:F>`, inline: true },
      { name: `Permissions (${permissions.length})`, value: trim(permissions.join(', ') || 'None'), inline: false },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function sendChannelInfo(interaction) {
  const channel = interaction.options.getChannel('channel') || interaction.channel;
  const parent = channel.parent ? `${channel.parent}` : 'None';

  const fields = [
    { name: 'Channel', value: `${channel}`, inline: true },
    { name: 'ID', value: channel.id, inline: true },
    { name: 'Type', value: channelTypeName(channel.type), inline: true },
    { name: 'Category', value: parent, inline: true },
    { name: 'Created', value: `<t:${Math.floor(channel.createdTimestamp / 1000)}:F>`, inline: true },
  ];

  if ('topic' in channel) fields.push({ name: 'Topic', value: trim(channel.topic || 'None'), inline: false });
  if ('rateLimitPerUser' in channel) fields.push({ name: 'Slowmode', value: `${channel.rateLimitPerUser || 0}s`, inline: true });
  if ('nsfw' in channel) fields.push({ name: 'NSFW', value: channel.nsfw ? 'Yes' : 'No', inline: true });

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`Channel Info - ${channel.name}`)
    .addFields(fields)
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function sendBotInfo(interaction) {
  const client = interaction.client;
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('T-0 Bot Info')
    .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Bot', value: `${client.user.tag}`, inline: true },
      { name: 'Servers', value: `${client.guilds.cache.size}`, inline: true },
      { name: 'Commands', value: `${client.commands?.size || 0}`, inline: true },
      { name: 'Ping', value: `${Math.round(client.ws.ping)}ms`, inline: true },
      { name: 'Uptime', value: formatDuration(client.uptime || 0), inline: true },
      { name: 'Node.js', value: process.version, inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

function command(name, description, options, execute) {
  let builder = new SlashCommandBuilder().setName(name).setDescription(description);
  builder = options(builder);
  return { data: builder, deferEarly: true, cooldown: 2, execute };
}

const userOption = builder => builder.addUserOption(opt => opt.setName('user').setDescription('User to check'));
const noOptions = builder => builder;
const roleOption = builder => builder.addRoleOption(opt => opt.setName('role').setDescription('Role to check').setRequired(true));
const channelOption = builder => builder.addChannelOption(opt => opt.setName('channel').setDescription('Channel to check'));

module.exports = [
  command('userinfo', 'Show detailed information about a user', userOption, sendUserInfo),
  command('ui', 'Shortcut for /userinfo', userOption, sendUserInfo),
  command('serverinfo', 'Show detailed information about this server', noOptions, sendServerInfo),
  command('si', 'Shortcut for /serverinfo', noOptions, sendServerInfo),
  command('avatar', 'Show a user avatar', userOption, sendAvatar),
  command('av', 'Shortcut for /avatar', userOption, sendAvatar),
  command('roleinfo', 'Show detailed information about a role', roleOption, sendRoleInfo),
  command('ri', 'Shortcut for /roleinfo', roleOption, sendRoleInfo),
  command('channelinfo', 'Show detailed information about a channel', channelOption, sendChannelInfo),
  command('ci', 'Shortcut for /channelinfo', channelOption, sendChannelInfo),
  command('botinfo', 'Show T-0 bot information', noOptions, sendBotInfo),
  command('bi', 'Shortcut for /botinfo', noOptions, sendBotInfo),
];
