const { Events, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const Suggestion = require('../models/Suggestion');
const SuggestionConfig = require('../models/SuggestionConfig');

function canReview(member) {
  return member.permissions.has(PermissionFlagsBits.ManageGuild) || member.permissions.has(PermissionFlagsBits.ManageMessages);
}

function buildSuggestionEmbed(suggestion, user) {
  const statusText = suggestion.status === 'approved' ? 'Approved' : suggestion.status === 'denied' ? 'Denied' : 'Pending Review';
  const color = suggestion.status === 'approved' ? 0x2ecc71 : suggestion.status === 'denied' ? 0xe74c3c : 0xf1c40f;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`Suggestion #${suggestion.number}`)
    .setDescription(suggestion.idea)
    .addFields(
      { name: 'Status', value: statusText, inline: true },
      { name: 'Submitted By', value: suggestion.anonymous ? 'Anonymous' : `<@${suggestion.userId}>`, inline: true },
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

async function sendReviewLog(interaction, suggestion) {
  const config = await SuggestionConfig.findOne({ guildId: interaction.guildId }).catch(() => null);
  if (!config?.logChannelId) return;

  const channel = interaction.guild.channels.cache.get(config.logChannelId);
  if (!channel?.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(suggestion.status === 'approved' ? 0x2ecc71 : 0xe74c3c)
    .setTitle(`Suggestion ${suggestion.status === 'approved' ? 'Approved' : 'Denied'}`)
    .addFields(
      { name: 'Suggestion', value: `#${suggestion.number}`, inline: true },
      { name: 'Reviewed By', value: `${interaction.user}`, inline: true },
      { name: 'Submitted By', value: suggestion.anonymous ? 'Anonymous' : `<@${suggestion.userId}>`, inline: true },
      { name: 'Idea', value: suggestion.idea.slice(0, 1024), inline: false },
    )
    .setTimestamp();

  await channel.send({ embeds: [embed] }).catch(() => {});
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('suggest_')) return;

    try {
      await interaction.deferReply({ ephemeral: true });

      if (!canReview(interaction.member)) {
        return interaction.editReply('You need Manage Server or Manage Messages to review suggestions.');
      }

      const [, action, suggestionId] = interaction.customId.split('_');
      const suggestion = await Suggestion.findById(suggestionId);
      if (!suggestion || suggestion.guildId !== interaction.guildId) {
        return interaction.editReply('Suggestion not found.');
      }

      if (suggestion.status !== 'pending') {
        return interaction.editReply(`Suggestion #${suggestion.number} was already ${suggestion.status}.`);
      }

      suggestion.status = action === 'approve' ? 'approved' : 'denied';
      suggestion.reviewedBy = interaction.user.id;
      suggestion.reviewedAt = new Date();
      await suggestion.save();

      const submitter = await interaction.client.users.fetch(suggestion.userId).catch(() => null);
      const embed = buildSuggestionEmbed(suggestion, submitter);
      const disabledRows = interaction.message.components.map(row => {
        const json = row.toJSON();
        json.components = json.components.map(component => ({ ...component, disabled: true }));
        return json;
      });

      await interaction.message.edit({ embeds: [embed], components: disabledRows }).catch(() => {});
      await sendReviewLog(interaction, suggestion);

      if (!suggestion.anonymous && submitter) {
        await submitter.send(`Your suggestion #${suggestion.number} in **${interaction.guild.name}** was **${suggestion.status}**.`).catch(() => {});
      }

      return interaction.editReply(`Suggestion #${suggestion.number} ${suggestion.status}.`);
    } catch (error) {
      console.error('Suggestion button error:', error);
      if (!interaction.replied && !interaction.deferred) {
        return interaction.reply({ content: 'Something went wrong while reviewing this suggestion.', ephemeral: true }).catch(() => {});
      }
      return interaction.editReply('Something went wrong while reviewing this suggestion.').catch(() => {});
    }
  },
};
