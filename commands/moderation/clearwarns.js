const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const Warning = require('../../models/Warning');
const ModCase = require('../../models/ModCase');
const { sendLog } = require('../../utils/logger');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addUserOption(opt => opt.setName('user').setDescription('Member to clear warnings for').setRequired(true))
    .addStringOption(opt => opt.setName('reason').setDescription('Clear reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers);
}

async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.editReply('❌ You need Moderate Members permission to clear warnings.');
  }

  const target = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason') || 'Warnings cleared';

  const deletedWarnings = await Warning.deleteMany({ userId: target.id, guildId: interaction.guildId });
  const clearedCases = await ModCase.updateMany(
    { guildId: interaction.guildId, targetId: target.id, action: 'warn', active: true },
    { $set: { active: false, reason: `${reason} (cleared)` } }
  );

  await sendLog(interaction.client, 'MOD', 'Warnings Cleared', [
    { name: 'Target', value: `${target.tag} (${target.id})`, inline: true },
    { name: 'Moderator', value: interaction.user.tag, inline: true },
    { name: 'Warnings Deleted', value: `${deletedWarnings.deletedCount || 0}`, inline: true },
    { name: 'Cases Cleared', value: `${clearedCases.modifiedCount || 0}`, inline: true },
    { name: 'Reason', value: reason, inline: false },
  ]);

  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('✅ Warnings Cleared')
    .addFields(
      { name: 'Member', value: `${target}`, inline: true },
      { name: 'Warnings Deleted', value: `${deletedWarnings.deletedCount || 0}`, inline: true },
      { name: 'Cases Cleared', value: `${clearedCases.modifiedCount || 0}`, inline: true },
      { name: 'Reason', value: reason, inline: false },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

module.exports = [
  { data: buildCommand('clearwarns', 'Clear all warnings for a member'), execute },
  { data: buildCommand('cw', 'Shortcut for /clearwarns'), execute },
];
