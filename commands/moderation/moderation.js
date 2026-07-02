const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } = require('discord.js');
const ModCase = require('../../models/ModCase');
const { sendLog } = require('../../utils/logger');

const ACTION_COLORS = {
  warn: 0xf1c40f,
  ban: 0xe74c3c,
  kick: 0xe67e22,
  timeout: 0x9b59b6,
  untimeout: 0x2ecc71,
  slowmode: 0x3498db,
  lock: 0xe74c3c,
  unlock: 0x2ecc71,
  note: 0x95a5a6,
};

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(sub =>
      sub.setName('warn')
        .setDescription('Warn a member and create a moderation case')
        .addUserOption(opt => opt.setName('user').setDescription('Member to warn').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Warning reason'))
    )
    .addSubcommand(sub =>
      sub.setName('warnings')
        .setDescription('View warnings for a member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to check').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('clearwarnings')
        .setDescription('Mark all active warnings for a member as cleared')
        .addUserOption(opt => opt.setName('user').setDescription('Member to clear').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Clear reason'))
    )
    .addSubcommand(sub =>
      sub.setName('ban')
        .setDescription('Ban a member and create a moderation case')
        .addUserOption(opt => opt.setName('user').setDescription('Member to ban').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Ban reason'))
        .addIntegerOption(opt => opt.setName('days').setDescription('Delete message history days').setMinValue(0).setMaxValue(7))
    )
    .addSubcommand(sub =>
      sub.setName('kick')
        .setDescription('Kick a member and create a moderation case')
        .addUserOption(opt => opt.setName('user').setDescription('Member to kick').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Kick reason'))
    )
    .addSubcommand(sub =>
      sub.setName('timeout')
        .setDescription('Timeout a member and create a moderation case')
        .addUserOption(opt => opt.setName('user').setDescription('Member to timeout').setRequired(true))
        .addIntegerOption(opt => opt.setName('minutes').setDescription('Timeout minutes').setRequired(true).setMinValue(1).setMaxValue(40320))
        .addStringOption(opt => opt.setName('reason').setDescription('Timeout reason'))
    )
    .addSubcommand(sub =>
      sub.setName('untimeout')
        .setDescription('Remove timeout from a member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to untimeout').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('cases')
        .setDescription('View moderation cases for a member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to check').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('case')
        .setDescription('View a moderation case by number')
        .addIntegerOption(opt => opt.setName('number').setDescription('Case number').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('reason')
        .setDescription('Update a moderation case reason')
        .addIntegerOption(opt => opt.setName('number').setDescription('Case number').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('reason').setDescription('New reason').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('note')
        .setDescription('Add a private moderation note to a member')
        .addUserOption(opt => opt.setName('user').setDescription('Member').setRequired(true))
        .addStringOption(opt => opt.setName('note').setDescription('Note text').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('slowmode')
        .setDescription('Set slowmode in this channel')
        .addIntegerOption(opt => opt.setName('seconds').setDescription('Seconds, 0 to disable').setRequired(true).setMinValue(0).setMaxValue(21600))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('lock')
        .setDescription('Lock the current text channel')
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('unlock')
        .setDescription('Unlock the current text channel')
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    );
}

function hasPerm(interaction, permission) {
  return interaction.memberPermissions?.has(permission) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
}

async function nextCaseNumber(guildId) {
  const last = await ModCase.findOne({ guildId }).sort({ caseNumber: -1 }).lean();
  return (last?.caseNumber || 0) + 1;
}

async function createCase(interaction, action, targetUser, reason, extra = {}) {
  const caseNumber = await nextCaseNumber(interaction.guildId);
  const modCase = await ModCase.create({
    guildId: interaction.guildId,
    caseNumber,
    action,
    targetId: targetUser.id,
    targetTag: targetUser.tag || targetUser.username || 'Unknown User',
    moderatorId: interaction.user.id,
    moderatorTag: interaction.user.tag,
    reason: reason || 'No reason provided',
    durationMs: extra.durationMs || null,
    active: extra.active !== false,
    metadata: extra.metadata || {},
  });
  return modCase;
}

function caseEmbed(modCase, title = null) {
  return new EmbedBuilder()
    .setColor(ACTION_COLORS[modCase.action] || 0x5865f2)
    .setTitle(title || `Moderation Case #${modCase.caseNumber}`)
    .addFields(
      { name: 'Action', value: modCase.action, inline: true },
      { name: 'Target', value: `${modCase.targetTag}\n${modCase.targetId}`, inline: true },
      { name: 'Moderator', value: `${modCase.moderatorTag}\n${modCase.moderatorId}`, inline: true },
      { name: 'Status', value: modCase.active ? 'Active' : 'Cleared', inline: true },
      { name: 'Reason', value: modCase.reason || 'No reason provided', inline: false },
    )
    .setFooter({ text: `Case #${modCase.caseNumber}` })
    .setTimestamp(modCase.createdAt || new Date());
}

async function replyCase(interaction, modCase, message) {
  const embed = caseEmbed(modCase, message);
  await interaction.editReply({ embeds: [embed] });
  await sendLog(interaction.client, 'MOD', message, [
    { name: 'Case', value: `#${modCase.caseNumber}`, inline: true },
    { name: 'Action', value: modCase.action, inline: true },
    { name: 'Target', value: `${modCase.targetTag} (${modCase.targetId})`, inline: true },
    { name: 'Moderator', value: modCase.moderatorTag, inline: true },
    { name: 'Reason', value: modCase.reason || 'No reason provided', inline: false },
  ]);
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: ['warnings', 'cases', 'case', 'reason', 'note', 'clearwarnings'].includes(sub) });

  if (['warn', 'timeout', 'untimeout'].includes(sub) && !hasPerm(interaction, PermissionFlagsBits.ModerateMembers)) {
    return interaction.editReply('You need Moderate Members permission for this action.');
  }
  if (sub === 'ban' && !hasPerm(interaction, PermissionFlagsBits.BanMembers)) {
    return interaction.editReply('You need Ban Members permission for this action.');
  }
  if (sub === 'kick' && !hasPerm(interaction, PermissionFlagsBits.KickMembers)) {
    return interaction.editReply('You need Kick Members permission for this action.');
  }
  if (['slowmode', 'lock', 'unlock'].includes(sub) && !hasPerm(interaction, PermissionFlagsBits.ManageChannels)) {
    return interaction.editReply('You need Manage Channels permission for this action.');
  }
  if (['case', 'cases', 'reason', 'note', 'clearwarnings'].includes(sub) && !hasPerm(interaction, PermissionFlagsBits.ModerateMembers)) {
    return interaction.editReply('You need Moderate Members permission for this action.');
  }

  if (sub === 'warn') {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const modCase = await createCase(interaction, 'warn', user, reason);
    await user.send(`You were warned in ${interaction.guild.name}. Reason: ${reason}`).catch(() => {});
    return replyCase(interaction, modCase, 'Member Warned');
  }

  if (sub === 'warnings') {
    const user = interaction.options.getUser('user');
    const warnings = await ModCase.find({ guildId: interaction.guildId, targetId: user.id, action: 'warn', active: true }).sort({ createdAt: -1 }).limit(10).lean();
    if (!warnings.length) return interaction.editReply(`${user.tag} has no active warnings.`);
    const embed = new EmbedBuilder()
      .setColor(0xf1c40f)
      .setTitle(`Warnings for ${user.tag}`)
      .setDescription(warnings.map(item => `#${item.caseNumber} - ${item.reason} (${new Date(item.createdAt).toLocaleDateString()})`).join('\n'));
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'clearwarnings') {
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'Warnings cleared';
    const result = await ModCase.updateMany({ guildId: interaction.guildId, targetId: user.id, action: 'warn', active: true }, { $set: { active: false, reason: `${reason} (cleared)` } });
    return interaction.editReply(`Cleared ${result.modifiedCount || 0} active warnings for ${user.tag}.`);
  }

  if (sub === 'ban') {
    const member = interaction.options.getMember('user');
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    const days = interaction.options.getInteger('days') || 0;
    if (!member) return interaction.editReply('Member not found in this server.');
    if (member.id === interaction.user.id) return interaction.editReply('You cannot ban yourself.');
    if (!member.bannable) return interaction.editReply('I cannot ban this member. Check my role position.');
    await user.send(`You were banned from ${interaction.guild.name}. Reason: ${reason}`).catch(() => {});
    await member.ban({ deleteMessageSeconds: days * 86400, reason });
    const modCase = await createCase(interaction, 'ban', user, reason, { metadata: { deletedMessageDays: days } });
    return replyCase(interaction, modCase, 'Member Banned');
  }

  if (sub === 'kick') {
    const member = interaction.options.getMember('user');
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!member) return interaction.editReply('Member not found in this server.');
    if (member.id === interaction.user.id) return interaction.editReply('You cannot kick yourself.');
    if (!member.kickable) return interaction.editReply('I cannot kick this member. Check my role position.');
    await user.send(`You were kicked from ${interaction.guild.name}. Reason: ${reason}`).catch(() => {});
    await member.kick(reason);
    const modCase = await createCase(interaction, 'kick', user, reason);
    return replyCase(interaction, modCase, 'Member Kicked');
  }

  if (sub === 'timeout') {
    const member = interaction.options.getMember('user');
    const user = interaction.options.getUser('user');
    const minutes = interaction.options.getInteger('minutes');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!member) return interaction.editReply('Member not found in this server.');
    if (!member.moderatable) return interaction.editReply('I cannot timeout this member. Check my role position.');
    const durationMs = minutes * 60 * 1000;
    await member.timeout(durationMs, reason);
    const modCase = await createCase(interaction, 'timeout', user, reason, { durationMs });
    return replyCase(interaction, modCase, `Member Timed Out for ${minutes} minutes`);
  }

  if (sub === 'untimeout') {
    const member = interaction.options.getMember('user');
    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!member) return interaction.editReply('Member not found in this server.');
    if (!member.moderatable) return interaction.editReply('I cannot remove timeout from this member. Check my role position.');
    await member.timeout(null, reason);
    const modCase = await createCase(interaction, 'untimeout', user, reason, { active: false });
    return replyCase(interaction, modCase, 'Member Timeout Removed');
  }

  if (sub === 'cases') {
    const user = interaction.options.getUser('user');
    const cases = await ModCase.find({ guildId: interaction.guildId, targetId: user.id }).sort({ createdAt: -1 }).limit(10).lean();
    if (!cases.length) return interaction.editReply(`${user.tag} has no moderation cases.`);
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`Moderation cases for ${user.tag}`)
      .setDescription(cases.map(item => `#${item.caseNumber} - ${item.action} - ${item.active ? 'active' : 'cleared'} - ${item.reason}`).join('\n'));
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'case') {
    const number = interaction.options.getInteger('number');
    const modCase = await ModCase.findOne({ guildId: interaction.guildId, caseNumber: number });
    if (!modCase) return interaction.editReply('Case not found.');
    return interaction.editReply({ embeds: [caseEmbed(modCase)] });
  }

  if (sub === 'reason') {
    const number = interaction.options.getInteger('number');
    const reason = interaction.options.getString('reason');
    const modCase = await ModCase.findOne({ guildId: interaction.guildId, caseNumber: number });
    if (!modCase) return interaction.editReply('Case not found.');
    modCase.reason = reason;
    await modCase.save();
    return interaction.editReply({ embeds: [caseEmbed(modCase, `Updated Case #${number}`)] });
  }

  if (sub === 'note') {
    const user = interaction.options.getUser('user');
    const note = interaction.options.getString('note');
    const modCase = await createCase(interaction, 'note', user, note, { active: false });
    return interaction.editReply({ embeds: [caseEmbed(modCase, 'Moderation Note Added')] });
  }

  if (sub === 'slowmode') {
    const seconds = interaction.options.getInteger('seconds');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!interaction.channel || interaction.channel.type !== ChannelType.GuildText) return interaction.editReply('Use this in a text channel.');
    await interaction.channel.setRateLimitPerUser(seconds, reason);
    const modCase = await createCase(interaction, 'slowmode', interaction.user, reason, { active: false, metadata: { channelId: interaction.channelId, seconds } });
    return replyCase(interaction, modCase, seconds ? `Slowmode set to ${seconds}s` : 'Slowmode disabled');
  }

  if (sub === 'lock' || sub === 'unlock') {
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!interaction.channel || interaction.channel.type !== ChannelType.GuildText) return interaction.editReply('Use this in a text channel.');
    const locked = sub === 'lock';
    await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: locked ? false : null }, { reason });
    const modCase = await createCase(interaction, sub, interaction.user, reason, { active: locked, metadata: { channelId: interaction.channelId } });
    return replyCase(interaction, modCase, locked ? 'Channel Locked' : 'Channel Unlocked');
  }
}

module.exports = [
  { data: buildCommand('moderation', 'ProBot-style moderation cases and tools'), execute },
  { data: buildCommand('mod', 'Shortcut for /moderation'), execute },
];
