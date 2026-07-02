const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ModCase = require('../../models/ModCase');
const { caseEmbed } = require('../../utils/modCaseManager');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View a moderation case')
        .addIntegerOption(opt => opt.setName('id').setDescription('Case ID').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('reason')
        .setDescription('Update a case reason')
        .addIntegerOption(opt => opt.setName('id').setDescription('Case ID').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('reason').setDescription('New reason').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);
}

async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.editReply('❌ You need Moderate Members permission to view cases.');
  }

  const sub = interaction.options.getSubcommand();
  const caseNumber = interaction.options.getInteger('id');
  const modCase = await ModCase.findOne({ guildId: interaction.guildId, caseNumber });

  if (!modCase) {
    return interaction.editReply('❌ Case not found.');
  }

  if (sub === 'reason') {
    modCase.reason = interaction.options.getString('reason');
    await modCase.save();
    return interaction.editReply({ embeds: [caseEmbed(modCase, `Updated Case #${caseNumber}`)] });
  }

  return interaction.editReply({ embeds: [caseEmbed(modCase)] });
}

module.exports = [
  { data: buildCommand('case', 'View or edit moderation cases'), execute },
  { data: buildCommand('c', 'Shortcut for /case'), execute },
];
