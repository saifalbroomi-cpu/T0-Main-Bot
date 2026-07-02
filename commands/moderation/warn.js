const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const Warning = require('../../models/Warning');
const { createModCase, caseEmbed, sendModCaseLog } = require('../../utils/modCaseManager');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addUserOption(opt => opt.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption(opt => opt.setName('reason').setDescription('Warning reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);
}

async function execute(interaction) {
  await interaction.deferReply();

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.editReply('❌ You need Moderate Members permission to warn members.');
  }

  const target = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason') || 'No reason provided';

  if (target.id === interaction.user.id) {
    return interaction.editReply('❌ You cannot warn yourself.');
  }

  if (target.bot) {
    return interaction.editReply('❌ You cannot warn a bot.');
  }

  await Warning.create({
    userId: target.id,
    guildId: interaction.guildId,
    moderatorId: interaction.user.id,
    reason,
    automod: false,
  });

  const totalWarnings = await Warning.countDocuments({ userId: target.id, guildId: interaction.guildId });
  const modCase = await createModCase(interaction, 'warn', target, reason, { metadata: { totalWarnings } });

  await target.send(`You were warned in ${interaction.guild.name}. Reason: ${reason}`).catch(() => {});
  await sendModCaseLog(interaction.client, modCase, 'Member Warned');

  const embed = caseEmbed(modCase, 'Member Warned')
    .addFields({ name: 'Total Warnings', value: `${totalWarnings}`, inline: true });

  return interaction.editReply({ embeds: [embed] });
}

module.exports = [
  { data: buildCommand('warn', 'Warn a member'), execute },
  { data: buildCommand('w', 'Shortcut for /warn'), execute },
];
