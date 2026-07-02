const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../../utils/logger');

const DURATIONS = {
  '60s': 60_000,
  '5m': 300_000,
  '10m': 600_000,
  '1h': 3_600_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout (mute) a member')
    .addUserOption(opt => opt.setName('user').setDescription('User to timeout').setRequired(true))
    .addStringOption(opt =>
      opt.setName('duration')
        .setDescription('Duration of timeout')
        .setRequired(true)
        .addChoices(
          { name: '60 seconds', value: '60s' },
          { name: '5 minutes', value: '5m' },
          { name: '10 minutes', value: '10m' },
          { name: '1 hour', value: '1h' },
          { name: '1 day', value: '1d' },
          { name: '1 week', value: '1w' },
        )
    )
    .addStringOption(opt => opt.setName('reason').setDescription('Reason for timeout'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    const target = interaction.options.getMember('user');
    const durationKey = interaction.options.getString('duration');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';
    const durationMs = DURATIONS[durationKey];

    if (!target) return interaction.reply({ content: '❌ User not found.', ephemeral: true });
    if (!target.moderatable) return interaction.reply({ content: '❌ I cannot timeout this user.', ephemeral: true });

    try {
      await target.timeout(durationMs, reason);

      const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('⏱️ Member Timed Out')
        .addFields(
          { name: 'User', value: `${target.user.tag} (${target.id})`, inline: true },
          { name: 'Moderator', value: interaction.user.tag, inline: true },
          { name: 'Duration', value: durationKey, inline: true },
          { name: 'Reason', value: reason },
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
      await sendLog(interaction.client, 'MOD', 'Member Timed Out', [
        { name: 'User', value: `${target.user.tag} (${target.id})`, inline: true },
        { name: 'Duration', value: durationKey, inline: true },
        { name: 'Reason', value: reason },
      ]);
    } catch (err) {
      console.error(err);
      interaction.reply({ content: '❌ Failed to timeout user.', ephemeral: true });
    }
  },
};
