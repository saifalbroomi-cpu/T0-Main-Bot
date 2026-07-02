const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ban = require('./ban');
const kick = require('./kick');
const timeout = require('./timeout');
const purge = require('./purge');

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('b')
      .setDescription('Shortcut for /ban')
      .addUserOption(opt => opt.setName('user').setDescription('User to ban').setRequired(true))
      .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
      .addIntegerOption(opt => opt.setName('days').setDescription('Days of messages to delete').setMinValue(0).setMaxValue(7))
      .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
    execute: ban.execute,
  },
  {
    data: new SlashCommandBuilder()
      .setName('k')
      .setDescription('Shortcut for /kick')
      .addUserOption(opt => opt.setName('user').setDescription('User to kick').setRequired(true))
      .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
      .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
    execute: kick.execute,
  },
  {
    data: new SlashCommandBuilder()
      .setName('t')
      .setDescription('Shortcut for /timeout')
      .addUserOption(opt => opt.setName('user').setDescription('User to timeout').setRequired(true))
      .addIntegerOption(opt => opt.setName('duration').setDescription('Duration in minutes').setRequired(true).setMinValue(1).setMaxValue(40320))
      .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
      .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
    execute: timeout.execute,
  },
  {
    data: new SlashCommandBuilder()
      .setName('p')
      .setDescription('Shortcut for /purge')
      .addIntegerOption(opt => opt.setName('amount').setDescription('Messages to delete').setRequired(true).setMinValue(1).setMaxValue(100))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
    execute: purge.execute,
  },
];
