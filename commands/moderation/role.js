const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sub =>
      sub.setName('give')
        .setDescription('Give a role to one member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to give the role to').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to give').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('take')
        .setDescription('Take a role from one member')
        .addUserOption(opt => opt.setName('user').setDescription('Member to remove the role from').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('massgive')
        .setDescription('Give a role to many members')
        .addRoleOption(opt => opt.setName('role').setDescription('Role to give').setRequired(true))
        .addRoleOption(opt => opt.setName('filter_role').setDescription('Only give it to members with this role'))
        .addBooleanOption(opt => opt.setName('include_bots').setDescription('Include bots too'))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('massremove')
        .setDescription('Remove a role from many members')
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove').setRequired(true))
        .addRoleOption(opt => opt.setName('filter_role').setDescription('Only remove it from members with this role'))
        .addBooleanOption(opt => opt.setName('include_bots').setDescription('Include bots too'))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    );
}

function roleSafetyError(interaction, role) {
  if (!role) return 'Role not found.';
  if (role.id === interaction.guild.id) return 'I cannot manage the everyone role.';
  if (role.managed) return 'I cannot manage bot/integration roles.';

  const botMember = interaction.guild.members.me;
  if (!botMember || role.position >= botMember.roles.highest.position) {
    return 'My highest role must be above that role.';
  }

  if (interaction.guild.ownerId !== interaction.user.id && role.position >= interaction.member.roles.highest.position) {
    return 'Your highest role must be above that role.';
  }

  return null;
}

async function fetchMember(interaction, user) {
  return interaction.guild.members.fetch(user.id).catch(() => null);
}

function buildResultEmbed({ title, role, target, reason, added, removed, skipped, failed, filterRole }) {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(title)
    .addFields(
      { name: 'Role', value: `${role}`, inline: true },
      { name: 'Reason', value: reason || 'No reason provided', inline: true },
    )
    .setTimestamp();

  if (target) {
    embed.addFields({ name: 'Member', value: `${target}`, inline: true });
  }

  if (filterRole) {
    embed.addFields({ name: 'Filter Role', value: `${filterRole}`, inline: true });
  }

  if (typeof added === 'number') embed.addFields({ name: 'Added', value: String(added), inline: true });
  if (typeof removed === 'number') embed.addFields({ name: 'Removed', value: String(removed), inline: true });
  if (typeof skipped === 'number') embed.addFields({ name: 'Skipped', value: String(skipped), inline: true });
  if (typeof failed === 'number') embed.addFields({ name: 'Failed', value: String(failed), inline: true });

  return embed;
}

async function runSingle(interaction, mode) {
  const user = interaction.options.getUser('user');
  const role = interaction.options.getRole('role');
  const reason = interaction.options.getString('reason') || 'No reason provided';

  const safetyError = roleSafetyError(interaction, role);
  if (safetyError) return interaction.editReply(safetyError);

  const member = await fetchMember(interaction, user);
  if (!member) return interaction.editReply('I could not find that member in this server.');

  if (mode === 'give') {
    if (member.roles.cache.has(role.id)) return interaction.editReply(`${member} already has ${role}.`);
    await member.roles.add(role, `${reason} - by ${interaction.user.tag}`);
    return interaction.editReply({
      embeds: [buildResultEmbed({ title: 'Role Given', role, target: member, reason })],
    });
  }

  if (!member.roles.cache.has(role.id)) return interaction.editReply(`${member} does not have ${role}.`);
  await member.roles.remove(role, `${reason} - by ${interaction.user.tag}`);
  return interaction.editReply({
    embeds: [buildResultEmbed({ title: 'Role Removed', role, target: member, reason })],
  });
}

async function runMass(interaction, mode) {
  const role = interaction.options.getRole('role');
  const filterRole = interaction.options.getRole('filter_role');
  const includeBots = interaction.options.getBoolean('include_bots') || false;
  const reason = interaction.options.getString('reason') || 'No reason provided';

  const safetyError = roleSafetyError(interaction, role);
  if (safetyError) return interaction.editReply(safetyError);

  await interaction.guild.members.fetch();

  let added = 0;
  let removed = 0;
  let skipped = 0;
  let failed = 0;

  const members = [...interaction.guild.members.cache.values()].filter(member => {
    if (!includeBots && member.user.bot) return false;
    if (filterRole && !member.roles.cache.has(filterRole.id)) return false;
    return true;
  });

  for (const member of members) {
    try {
      if (mode === 'massgive') {
        if (member.roles.cache.has(role.id)) {
          skipped += 1;
          continue;
        }
        await member.roles.add(role, `${reason} - mass role by ${interaction.user.tag}`);
        added += 1;
      } else {
        if (!member.roles.cache.has(role.id)) {
          skipped += 1;
          continue;
        }
        await member.roles.remove(role, `${reason} - mass role by ${interaction.user.tag}`);
        removed += 1;
      }
    } catch (err) {
      failed += 1;
    }
  }

  return interaction.editReply({
    embeds: [
      buildResultEmbed({
        title: mode === 'massgive' ? 'Mass Role Give Complete' : 'Mass Role Remove Complete',
        role,
        reason,
        added,
        removed,
        skipped,
        failed,
        filterRole,
      }),
    ],
  });
}

async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const sub = interaction.options.getSubcommand();
  if (sub === 'give' || sub === 'take') {
    return runSingle(interaction, sub);
  }

  if (sub === 'massgive' || sub === 'massremove') {
    return runMass(interaction, sub);
  }
}

module.exports = [
  { data: buildCommand('role', 'Give, take, and mass manage roles'), execute },
  { data: buildCommand('rl', 'Shortcut for /role'), execute },
];
