const { SlashCommandBuilder } = require('discord.js');
const economyExports = require('./economy');
const economy = Array.isArray(economyExports) ? economyExports[0] : economyExports;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('e')
    .setDescription('Shortcut for /economy')
    .addSubcommand(sub =>
      sub.setName('balance')
        .setDescription('Check your balance')
        .addUserOption(opt => opt.setName('user').setDescription('User to check'))
    )
    .addSubcommand(sub =>
      sub.setName('daily')
        .setDescription('Claim your daily coins')
    )
    .addSubcommand(sub =>
      sub.setName('deposit')
        .setDescription('Deposit coins to your bank')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to deposit').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('withdraw')
        .setDescription('Withdraw coins from your bank')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to withdraw').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('transfer')
        .setDescription('Transfer coins to another user')
        .addUserOption(opt => opt.setName('user').setDescription('User to transfer to').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to transfer').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('leaderboard')
        .setDescription('Show the richest members')
    ),
  async execute(interaction) {
    if (!economy?.execute) {
      throw new Error('Economy command handler is missing.');
    }
    return economy.execute(interaction);
  },
};
