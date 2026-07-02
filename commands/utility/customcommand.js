const { SlashCommandBuilder } = require('discord.js');
const { runSlashCustomCommand } = require('../../utils/customCommandRunner');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addSubcommand(sub =>
      sub.setName('run')
        .setDescription('Run a custom server command')
        .addStringOption(opt => opt.setName('name').setDescription('Custom command name').setRequired(true))
        .addStringOption(opt => opt.setName('args').setDescription('Extra text for {args}'))
        .addUserOption(opt => opt.setName('target').setDescription('Target user for {target}'))
    );
}

async function execute(interaction) {
  await interaction.deferReply();
  await runSlashCustomCommand(interaction);
}

module.exports = [
  {
    data: buildCommand('customcommand', 'Run custom server commands'),
    execute,
  },
  {
    data: buildCommand('cc', 'Shortcut for /customcommand'),
    execute,
  },
];
