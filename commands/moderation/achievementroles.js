const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const AchievementRole = require('../../models/AchievementRole');
const UserAchievementRole = require('../../models/UserAchievementRole');
const { TYPE_LABELS } = require('../../utils/achievementManager');

const TYPE_CHOICES = [
  { name: 'Level', value: 'level' },
  { name: 'Economy money goal', value: 'economy' },
  { name: 'Chat messages', value: 'chat' },
  { name: 'Gambling plays', value: 'gambling' },
  { name: 'Investing trades', value: 'investing' },
  { name: 'Voice minutes', value: 'voice' },
  { name: 'Tickets opened', value: 'tickets_opened' },
  { name: 'Tickets helped', value: 'tickets_helped' },
];

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add an achievement role milestone')
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('What stat unlocks this role')
            .setRequired(true)
            .addChoices(...TYPE_CHOICES)
        )
        .addIntegerOption(opt =>
          opt.setName('requirement')
            .setDescription('Number needed to unlock this role')
            .setRequired(true)
            .setMinValue(1)
        )
        .addRoleOption(opt =>
          opt.setName('role')
            .setDescription('Role to give')
            .setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName('name')
            .setDescription('Achievement name, like Level 5 or Chatter')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('List achievement role milestones')
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove an achievement role milestone')
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Milestone type')
            .setRequired(true)
            .addChoices(...TYPE_CHOICES)
        )
        .addIntegerOption(opt =>
          opt.setName('requirement')
            .setDescription('Requirement number')
            .setRequired(true)
            .setMinValue(1)
        )
        .addRoleOption(opt =>
          opt.setName('role')
            .setDescription('Role to remove from milestones')
            .setRequired(true)
        )
    );
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  if (sub === 'add') {
    const type = interaction.options.getString('type');
    const requirement = interaction.options.getInteger('requirement');
    const role = interaction.options.getRole('role');
    const name = interaction.options.getString('name') ?? `${TYPE_LABELS[type] || type} ${requirement.toLocaleString()}`;

    if (role.managed) {
      return interaction.editReply('I cannot give managed/integration roles.');
    }

    if (role.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.editReply('My role must be higher than that achievement role.');
    }

    const existing = await AchievementRole.findOne({
      guildId: interaction.guildId,
      type,
      requirement,
      roleId: role.id,
    });

    if (existing) {
      existing.name = name;
      await existing.save();
      return interaction.editReply(`Updated achievement role **${name}** -> ${role}.`);
    }

    await AchievementRole.create({
      guildId: interaction.guildId,
      type,
      requirement,
      roleId: role.id,
      name,
    });

    return interaction.editReply(`Added achievement role **${name}** -> ${role}.`);
  }

  if (sub === 'list') {
    const roles = await AchievementRole.find({ guildId: interaction.guildId }).sort({ type: 1, requirement: 1 });

    if (!roles.length) {
      return interaction.editReply('No achievement role milestones are configured yet.');
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Achievement Role Milestones')
      .setDescription(roles.map((item, index) => {
        return `**${index + 1}. ${item.name}**\n${TYPE_LABELS[item.type] || item.type}: ${item.requirement.toLocaleString()} -> <@&${item.roleId}>`;
      }).join('\n\n'))
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'remove') {
    const type = interaction.options.getString('type');
    const requirement = interaction.options.getInteger('requirement');
    const role = interaction.options.getRole('role');

    const deleted = await AchievementRole.findOneAndDelete({
      guildId: interaction.guildId,
      type,
      requirement,
      roleId: role.id,
    });

    if (!deleted) {
      return interaction.editReply('That achievement role milestone was not found.');
    }

    await UserAchievementRole.deleteMany({ achievementRoleId: deleted._id });
    return interaction.editReply(`Removed achievement role **${deleted.name}**.`);
  }
}

module.exports = [
  {
    data: buildCommand('achievementroles', 'Configure automatic achievement roles'),
    execute,
  },
  {
    data: buildCommand('ar', 'Shortcut for /achievementroles'),
    execute,
  },
];
