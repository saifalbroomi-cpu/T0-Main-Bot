const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getOrCreateSecurityConfig, setLockdown } = require('../../utils/securityManager');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View security status')
    )
    .addSubcommand(sub =>
      sub.setName('lockdown')
        .setDescription('Lock text channels during a raid')
        .addStringOption(opt => opt.setName('reason').setDescription('Lockdown reason'))
    )
    .addSubcommand(sub =>
      sub.setName('unlock')
        .setDescription('Remove lockdown from text channels')
        .addStringOption(opt => opt.setName('reason').setDescription('Unlock reason'))
    )
    .addSubcommand(sub =>
      sub.setName('whitelist_add')
        .setDescription('Ignore a trusted user in anti-nuke checks')
        .addUserOption(opt => opt.setName('user').setDescription('Trusted user').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('whitelist_remove')
        .setDescription('Remove a user from anti-nuke whitelist')
        .addUserOption(opt => opt.setName('user').setDescription('User to remove').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('whitelist_list')
        .setDescription('View anti-nuke whitelisted users')
    );
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  const config = await getOrCreateSecurityConfig(interaction.guildId);

  if (sub === 'status') {
    const embed = new EmbedBuilder()
      .setColor(config.lockdown?.active ? 0xe74c3c : 0x2ecc71)
      .setTitle('Security Status')
      .addFields(
        { name: 'Security Enabled', value: config.enabled ? 'Yes' : 'No', inline: true },
        { name: 'Anti-Raid', value: config.antiRaid?.enabled ? 'On' : 'Off', inline: true },
        { name: 'Anti-Nuke', value: config.antiNuke?.enabled ? 'On' : 'Off', inline: true },
        { name: 'Lockdown', value: config.lockdown?.active ? 'Active' : 'Inactive', inline: true },
        { name: 'Raid Limit', value: `${config.antiRaid?.joinLimit || 6} joins / ${config.antiRaid?.windowSeconds || 30}s`, inline: true },
        { name: 'Nuke Limit', value: `${config.antiNuke?.maxActions || 3} actions / ${config.antiNuke?.windowSeconds || 20}s`, inline: true },
        { name: 'Raid Action', value: config.antiRaid?.action || 'lockdown', inline: true },
        { name: 'Nuke Action', value: config.antiNuke?.action || 'lockdown', inline: true },
        { name: 'Whitelisted Users', value: `${config.antiNuke?.ignoredUserIds?.length || 0}`, inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'lockdown') {
    const reason = interaction.options.getString('reason') || 'Manual lockdown';
    await setLockdown(interaction.guild, true, reason, interaction.user.id);
    return interaction.editReply('🔒 Lockdown enabled. Public text channels are now blocked from normal sending.');
  }

  if (sub === 'unlock') {
    const reason = interaction.options.getString('reason') || 'Manual unlock';
    await setLockdown(interaction.guild, false, reason, interaction.user.id);
    return interaction.editReply('🔓 Lockdown disabled. Text channel sending permissions were restored.');
  }

  if (sub === 'whitelist_add') {
    const user = interaction.options.getUser('user');
    config.antiNuke = config.antiNuke || {};
    config.antiNuke.ignoredUserIds = config.antiNuke.ignoredUserIds || [];
    if (!config.antiNuke.ignoredUserIds.includes(user.id)) config.antiNuke.ignoredUserIds.push(user.id);
    await config.save();
    return interaction.editReply(`✅ ${user.tag} is now ignored by anti-nuke checks.`);
  }

  if (sub === 'whitelist_remove') {
    const user = interaction.options.getUser('user');
    config.antiNuke = config.antiNuke || {};
    config.antiNuke.ignoredUserIds = (config.antiNuke.ignoredUserIds || []).filter(id => id !== user.id);
    await config.save();
    return interaction.editReply(`✅ ${user.tag} was removed from the anti-nuke whitelist.`);
  }

  if (sub === 'whitelist_list') {
    const users = config.antiNuke?.ignoredUserIds || [];
    if (!users.length) return interaction.editReply('No anti-nuke whitelisted users yet.');
    return interaction.editReply(users.map(id => `<@${id}> (${id})`).join('\n'));
  }
}

module.exports = [
  {
    data: buildCommand('security', 'Security tools and lockdown controls'),
    execute,
  },
  {
    data: buildCommand('sec', 'Shortcut for /security'),
    execute,
  },
];
