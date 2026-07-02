const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');

function buildCommand(name, description) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub =>
      sub.setName('set')
        .setDescription('Set the bot online/offline log channel')
        .addChannelOption(opt =>
          opt.setName('channel')
            .setDescription('Channel where bot status logs will be sent')
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        )
    )
    .addSubcommand(sub => sub.setName('off').setDescription('Turn off bot status logs'))
    .addSubcommand(sub => sub.setName('status').setDescription('View the current bot status log setting'));
}

async function getOrCreateConfig(guildId) {
  let config = await GuildConfig.findOne({ guildId });
  if (!config) {
    config = new GuildConfig({ guildId });
  }
  return config;
}

async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  await interaction.deferReply({ ephemeral: true });

  const config = await getOrCreateConfig(interaction.guildId);
  config.botStatusLog ??= { enabled: false, channelId: null };

  if (sub === 'set') {
    const channel = interaction.options.getChannel('channel');
    config.botStatusLog = { enabled: true, channelId: channel.id };
    await config.save();

    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle('✅ Bot Status Logs Enabled')
      .setDescription(`Online/offline messages will be sent in ${channel}.`)
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  }

  if (sub === 'off') {
    config.botStatusLog = { enabled: false, channelId: null };
    await config.save();
    return interaction.editReply('✅ Bot status logs are now disabled.');
  }

  if (sub === 'status') {
    if (!config.botStatusLog?.enabled || !config.botStatusLog?.channelId) {
      return interaction.editReply('Bot status logs are disabled.');
    }

    return interaction.editReply(`Bot status logs are enabled in <#${config.botStatusLog.channelId}>.`);
  }
}

module.exports = [
  { data: buildCommand('botstatuslog', 'Configure bot online/offline logs'), execute },
  { data: buildCommand('bsl', 'Shortcut for /botstatuslog'), execute },
];
