const { SlashCommandBuilder } = require('discord.js');
const economyExports = require('./economy');
const economy = Array.isArray(economyExports) ? economyExports[0] : economyExports;

function withEconomySubcommand(subcommand) {
  return async function execute(interaction) {
    const originalGetSubcommand = interaction.options.getSubcommand.bind(interaction.options);
    interaction.options.getSubcommand = () => subcommand;

    try {
      if (!economy?.execute) {
        throw new Error('Economy command handler is missing.');
      }
      await economy.execute(interaction);
    } finally {
      interaction.options.getSubcommand = originalGetSubcommand;
    }
  };
}

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('wallet')
      .setDescription('Shortcut for /economy balance')
      .addUserOption(opt => opt.setName('user').setDescription('User to check')),
    execute: withEconomySubcommand('balance'),
  },
  {
    data: new SlashCommandBuilder()
      .setName('cdm')
      .setDescription('Shortcut for /economy deposit')
      .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to deposit').setRequired(true).setMinValue(1)),
    execute: withEconomySubcommand('deposit'),
  },
  {
    data: new SlashCommandBuilder()
      .setName('atm')
      .setDescription('Shortcut for /economy withdraw')
      .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to withdraw').setRequired(true).setMinValue(1)),
    execute: withEconomySubcommand('withdraw'),
  },
];
