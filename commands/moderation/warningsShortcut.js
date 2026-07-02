const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const warnings = require('./warnings');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ws')
    .setDescription('Shortcut for /warnings')
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('View warnings for a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to check').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add a warning to a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to warn').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for warning'))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove a warning from a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to remove warning from').setRequired(true))
        .addStringOption(opt => opt.setName('warning_id').setDescription('Warning ID to remove').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('clear')
        .setDescription('Clear all warnings for a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to clear warnings for').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  execute: warnings.execute,
};
