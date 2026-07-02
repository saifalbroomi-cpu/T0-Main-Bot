const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const CountingConfig = require('../../models/CountingConfig');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Set up the counting channel')
        .addChannelOption(opt => opt.setName('channel').setDescription('Counting channel').setRequired(true))
        .addIntegerOption(opt => opt.setName('start').setDescription('Number to start from').setMinValue(0))
        .addBooleanOption(opt => opt.setName('delete_wrong').setDescription('Delete wrong numbers'))
        .addBooleanOption(opt => opt.setName('reset_wrong').setDescription('Reset to 0 when someone makes a mistake'))
        .addBooleanOption(opt => opt.setName('same_user_twice').setDescription('Allow one user to count twice in a row'))
    )
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View counting status')
    )
    .addSubcommand(sub =>
      sub.setName('reset')
        .setDescription('Reset the count')
        .addIntegerOption(opt => opt.setName('number').setDescription('Number to reset to').setMinValue(0))
    )
    .addSubcommand(sub =>
      sub.setName('disable')
        .setDescription('Disable counting')
    );
}

async function getOrCreate(guildId) {
  let config = await CountingConfig.findOne({ guildId });
  if (!config) config = await CountingConfig.create({ guildId });
  return config;
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  const config = await getOrCreate(interaction.guildId);

  if (sub === 'setup') {
    const channel = interaction.options.getChannel('channel');
    const start = interaction.options.getInteger('start') ?? 0;
    const deleteWrong = interaction.options.getBoolean('delete_wrong');
    const resetWrong = interaction.options.getBoolean('reset_wrong');
    const sameUserTwice = interaction.options.getBoolean('same_user_twice');

    config.enabled = true;
    config.channelId = channel.id;
    config.currentNumber = start;
    config.highScore = Math.max(config.highScore || 0, start);
    config.lastUserId = null;
    config.lastMessageId = null;
    if (deleteWrong !== null) config.deleteWrong = deleteWrong;
    if (resetWrong !== null) config.resetOnWrong = resetWrong;
    if (sameUserTwice !== null) config.allowSameUserTwice = sameUserTwice;
    await config.save();

    return interaction.editReply(`✅ Counting enabled in ${channel}. Next number is **${(start + 1).toLocaleString()}**.`);
  }

  if (sub === 'status') {
    const embed = new EmbedBuilder()
      .setColor(config.enabled ? 0x2ecc71 : 0xe74c3c)
      .setTitle('Counting Status')
      .addFields(
        { name: 'Enabled', value: config.enabled ? 'Yes' : 'No', inline: true },
        { name: 'Channel', value: config.channelId ? `<#${config.channelId}>` : 'Not set', inline: true },
        { name: 'Current Number', value: (config.currentNumber || 0).toLocaleString(), inline: true },
        { name: 'Next Number', value: ((config.currentNumber || 0) + 1).toLocaleString(), inline: true },
        { name: 'High Score', value: (config.highScore || 0).toLocaleString(), inline: true },
        { name: 'Same User Twice', value: config.allowSameUserTwice ? 'Allowed' : 'Blocked', inline: true },
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'reset') {
    const number = interaction.options.getInteger('number') ?? 0;
    config.currentNumber = number;
    config.lastUserId = null;
    config.lastMessageId = null;
    await config.save();
    return interaction.editReply(`✅ Count reset. Next number is **${(number + 1).toLocaleString()}**.`);
  }

  if (sub === 'disable') {
    config.enabled = false;
    await config.save();
    return interaction.editReply('✅ Counting disabled.');
  }
}

module.exports = [
  {
    data: buildCommand('counting', 'Manage the counting system'),
    execute,
  },
  {
    data: buildCommand('count', 'Shortcut for /counting'),
    execute,
  },
];
