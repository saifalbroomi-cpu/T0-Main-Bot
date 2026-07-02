const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const QuarantineCase = require('../../models/QuarantineCase');
const { getOrCreateSecurityConfig } = require('../../utils/securityManager');
const { getOrCreateQuarantineRole, quarantineMember, releaseMember } = require('../../utils/quarantineManager');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Create or repair the quarantine role and channel blocks')
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Quarantine a member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to quarantine').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Release a member from quarantine')
        .addUserOption(opt => opt.setName('user').setDescription('Member to release').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('List currently quarantined members')
    )
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View quarantine settings')
    );
}

function canModerate(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  if (!canModerate(interaction)) return interaction.editReply('You need Moderate Members permission to use quarantine.');

  if (sub === 'setup') {
    const config = await getOrCreateSecurityConfig(interaction.guildId);
    const role = await getOrCreateQuarantineRole(interaction.guild, config);
    return interaction.editReply(`Quarantine is ready. Role: ${role}`);
  }

  if (sub === 'status') {
    const config = await getOrCreateSecurityConfig(interaction.guildId);
    const activeCount = await QuarantineCase.countDocuments({ guildId: interaction.guildId, active: true });
    const role = config.quarantine?.roleId ? `<@&${config.quarantine.roleId}>` : 'Not set';
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Quarantine Status')
      .addFields(
        { name: 'Enabled', value: config.quarantine?.enabled === false ? 'No' : 'Yes', inline: true },
        { name: 'Role', value: role, inline: true },
        { name: 'DM User', value: config.quarantine?.dmUser === false ? 'No' : 'Yes', inline: true },
        { name: 'Active Quarantines', value: `${activeCount}`, inline: true },
      )
      .setTimestamp();
    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'add') {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!member) return interaction.editReply('Member not found in this server.');
    if (member.id === interaction.user.id) return interaction.editReply('You cannot quarantine yourself.');
    if (member.id === interaction.guild.ownerId) return interaction.editReply('You cannot quarantine the server owner.');
    if (member.roles.highest.position >= interaction.member.roles.highest.position && interaction.guild.ownerId !== interaction.user.id) {
      return interaction.editReply('You cannot quarantine a member with an equal or higher role than you.');
    }
    if (!member.moderatable) return interaction.editReply('I cannot quarantine this member. Move my role higher.');

    const result = await quarantineMember(member, interaction.user, reason);
    if (result.existing) return interaction.editReply(`${member.user.tag} is already quarantined.`);

    const embed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle('Member Quarantined')
      .addFields(
        { name: 'User', value: `${member.user.tag} (${member.id})`, inline: false },
        { name: 'Reason', value: reason, inline: false },
        { name: 'Role', value: `${result.role}`, inline: true },
        { name: 'Saved Roles', value: `${result.case.removedRoleIds.length}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'remove') {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') || 'No reason provided';
    if (!member) return interaction.editReply('Member not found in this server.');

    const released = await releaseMember(member, interaction.user, reason);
    if (!released) return interaction.editReply(`${member.user.tag} is not currently quarantined.`);

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle('Member Released From Quarantine')
      .addFields(
        { name: 'User', value: `${member.user.tag} (${member.id})`, inline: false },
        { name: 'Reason', value: reason, inline: false },
        { name: 'Roles Restored', value: `${released.removedRoleIds.length}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'list') {
    const active = await QuarantineCase.find({ guildId: interaction.guildId, active: true }).sort({ createdAt: -1 }).limit(25).lean();
    if (!active.length) return interaction.editReply('No members are currently quarantined.');

    const embed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle('Active Quarantines')
      .setDescription(active.map(item => `<@${item.userId}> - ${item.reason} - ${new Date(item.createdAt).toLocaleString()}`).join('\n'))
      .setFooter({ text: `${active.length} shown` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }
}

module.exports = [
  { data: buildCommand('quarantine', 'Isolate risky members and restore them later'), execute },
  { data: buildCommand('q', 'Shortcut for /quarantine'), execute },
];
