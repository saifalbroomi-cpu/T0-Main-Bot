const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, ChannelType } = require('discord.js');
const Suggestion = require('../../models/Suggestion');
const SuggestionConfig = require('../../models/SuggestionConfig');

async function getConfig(guildId) {
  let config = await SuggestionConfig.findOne({ guildId });
  if (!config) config = await SuggestionConfig.create({ guildId });
  return config;
}

function canManage(member) {
  return member.permissions.has(PermissionFlagsBits.ManageGuild) || member.permissions.has(PermissionFlagsBits.ManageMessages);
}

function buildSuggestionEmbed(suggestion, user) {
  const authorText = suggestion.anonymous ? 'Anonymous' : `${user}`;
  const statusText = suggestion.status === 'approved' ? 'Approved' : suggestion.status === 'denied' ? 'Denied' : 'Pending Review';
  const color = suggestion.status === 'approved' ? 0x2ecc71 : suggestion.status === 'denied' ? 0xe74c3c : 0xf1c40f;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`Suggestion #${suggestion.number}`)
    .setDescription(suggestion.idea)
    .addFields(
      { name: 'Status', value: statusText, inline: true },
      { name: 'Submitted By', value: authorText, inline: true },
    )
    .setTimestamp(suggestion.createdAt);

  if (!suggestion.anonymous && user?.displayAvatarURL) {
    embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
  }

  if (suggestion.reviewedBy) {
    embed.addFields({ name: 'Reviewed By', value: `<@${suggestion.reviewedBy}>`, inline: true });
  }

  return embed;
}

function buildButtons(suggestionId, disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`suggest_approve_${suggestionId}`)
      .setLabel('Approve')
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(`suggest_deny_${suggestionId}`)
      .setLabel('Deny')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled),
  );
}

async function submitSuggestion(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const config = await getConfig(interaction.guildId);
  if (!config.enabled) return interaction.editReply('Suggestions are disabled in this server.');
  if (!config.channelId) return interaction.editReply('Suggestions are not set up yet. Ask an admin to use `/suggestconfig setup`.');

  const channel = interaction.guild.channels.cache.get(config.channelId);
  if (!channel?.isTextBased()) return interaction.editReply('The suggestions channel is missing or invalid. Ask an admin to run `/suggestconfig setup` again.');

  const idea = interaction.options.getString('idea');
  const anonymous = config.allowAnonymous && (interaction.options.getBoolean('anonymous') ?? false);
  const number = await Suggestion.countDocuments({ guildId: interaction.guildId }) + 1;

  const suggestion = await Suggestion.create({
    guildId: interaction.guildId,
    channelId: channel.id,
    number,
    userId: interaction.user.id,
    idea,
    anonymous,
  });

  const embed = buildSuggestionEmbed(suggestion, interaction.user);
  const message = await channel.send({ embeds: [embed], components: [buildButtons(suggestion.id)] });
  await message.react('👍').catch(() => {});
  await message.react('👎').catch(() => {});

  suggestion.messageId = message.id;
  await suggestion.save();

  return interaction.editReply(`Suggestion #${suggestion.number} sent to ${channel}.`);
}

async function setupSuggestions(interaction) {
  await interaction.deferReply({ ephemeral: true });
  if (!canManage(interaction.member)) return interaction.editReply('You need Manage Server or Manage Messages to set up suggestions.');

  const channel = interaction.options.getChannel('channel');
  const logChannel = interaction.options.getChannel('log_channel');
  const enabled = interaction.options.getBoolean('enabled') ?? true;
  const allowAnonymous = interaction.options.getBoolean('allow_anonymous') ?? true;

  if (!channel || !channel.isTextBased() || channel.type === ChannelType.DM) {
    return interaction.editReply('Please choose a valid server text channel.');
  }

  if (logChannel && !logChannel.isTextBased()) {
    return interaction.editReply('The log channel must be a text channel.');
  }

  const config = await getConfig(interaction.guildId);
  config.enabled = enabled;
  config.channelId = channel.id;
  config.logChannelId = logChannel?.id || null;
  config.allowAnonymous = allowAnonymous;
  await config.save();

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Suggestion System Updated')
    .addFields(
      { name: 'Enabled', value: enabled ? 'Yes' : 'No', inline: true },
      { name: 'Channel', value: `${channel}`, inline: true },
      { name: 'Log Channel', value: logChannel ? `${logChannel}` : 'None', inline: true },
      { name: 'Anonymous Suggestions', value: allowAnonymous ? 'Allowed' : 'Disabled', inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function suggestionStatus(interaction) {
  await interaction.deferReply({ ephemeral: true });
  if (!canManage(interaction.member)) return interaction.editReply('You need Manage Server or Manage Messages to view suggestion settings.');

  const config = await getConfig(interaction.guildId);
  const total = await Suggestion.countDocuments({ guildId: interaction.guildId });
  const pending = await Suggestion.countDocuments({ guildId: interaction.guildId, status: 'pending' });
  const approved = await Suggestion.countDocuments({ guildId: interaction.guildId, status: 'approved' });
  const denied = await Suggestion.countDocuments({ guildId: interaction.guildId, status: 'denied' });

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Suggestion Status')
    .addFields(
      { name: 'Enabled', value: config.enabled ? 'Yes' : 'No', inline: true },
      { name: 'Channel', value: config.channelId ? `<#${config.channelId}>` : 'Not set', inline: true },
      { name: 'Log Channel', value: config.logChannelId ? `<#${config.logChannelId}>` : 'None', inline: true },
      { name: 'Total', value: `${total}`, inline: true },
      { name: 'Pending', value: `${pending}`, inline: true },
      { name: 'Approved', value: `${approved}`, inline: true },
      { name: 'Denied', value: `${denied}`, inline: true },
    )
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

async function listSuggestions(interaction) {
  await interaction.deferReply({ ephemeral: true });
  if (!canManage(interaction.member)) return interaction.editReply('You need Manage Server or Manage Messages to list suggestions.');

  const status = interaction.options.getString('status') || 'pending';
  const suggestions = await Suggestion.find({ guildId: interaction.guildId, status }).sort({ createdAt: -1 }).limit(10);

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`${status[0].toUpperCase()}${status.slice(1)} Suggestions`)
    .setDescription(suggestions.length ? suggestions.map(s => `#${s.number} - ${s.idea.slice(0, 120)}${s.idea.length > 120 ? '...' : ''}`).join('\n') : 'No suggestions found.')
    .setTimestamp();

  return interaction.editReply({ embeds: [embed] });
}

function createSubmitCommand(name, description) {
  return {
    data: new SlashCommandBuilder()
      .setName(name)
      .setDescription(description)
      .addStringOption(opt => opt.setName('idea').setDescription('Your suggestion').setRequired(true).setMaxLength(1000))
      .addBooleanOption(opt => opt.setName('anonymous').setDescription('Hide your name if anonymous suggestions are allowed')),
    cooldown: 10,
    execute: submitSuggestion,
  };
}

function createConfigCommand(name, description) {
  return {
    data: new SlashCommandBuilder()
      .setName(name)
      .setDescription(description)
      .addSubcommand(sub =>
        sub.setName('setup')
          .setDescription('Set the suggestions channel')
          .addChannelOption(opt => opt.setName('channel').setDescription('Where suggestions are posted').setRequired(true))
          .addChannelOption(opt => opt.setName('log_channel').setDescription('Optional private staff log channel'))
          .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable or disable suggestions'))
          .addBooleanOption(opt => opt.setName('allow_anonymous').setDescription('Allow anonymous suggestions')),
      )
      .addSubcommand(sub => sub.setName('status').setDescription('View suggestion settings and counts'))
      .addSubcommand(sub =>
        sub.setName('list')
          .setDescription('List recent suggestions')
          .addStringOption(opt => opt.setName('status').setDescription('Which suggestions to list').addChoices(
            { name: 'Pending', value: 'pending' },
            { name: 'Approved', value: 'approved' },
            { name: 'Denied', value: 'denied' },
          )),
      ),
    cooldown: 3,
    async execute(interaction) {
      const sub = interaction.options.getSubcommand();
      if (sub === 'setup') return setupSuggestions(interaction);
      if (sub === 'status') return suggestionStatus(interaction);
      if (sub === 'list') return listSuggestions(interaction);
    },
  };
}

module.exports = [
  createSubmitCommand('suggest', 'Send a suggestion to the server'),
  createSubmitCommand('sg', 'Shortcut for /suggest'),
  createConfigCommand('suggestconfig', 'Manage the suggestion system'),
  createConfigCommand('scfg', 'Shortcut for /suggestconfig'),
];
