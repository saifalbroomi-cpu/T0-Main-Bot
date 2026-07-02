const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const User = require('../../models/User');

function getXpForLevel(level) {
  return level * 100 + 100;
}

function getProgressBar(current, needed) {
  const filled = Math.round((current / needed) * 10);
  const empty = 10 - filled;
  return '█'.repeat(filled) + '░'.repeat(empty);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Check your rank and XP')
    .addUserOption(opt => opt.setName('user').setDescription('User to check')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;

    await interaction.deferReply();

    try {
      let user = await User.findOne({ userId: target.id, guildId: interaction.guildId });

      if (!user) {
        return interaction.editReply(`❌ **${target.tag}** hasn't earned any XP yet!`);
      }

      // Get rank position
      const rank = await User.countDocuments({
        guildId: interaction.guildId,
        totalXp: { $gt: user.totalXp },
      }) + 1;

      const xpNeeded = getXpForLevel(user.level);
      const xpProgress = user.xp;
      const progressBar = getProgressBar(xpProgress, xpNeeded);

      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`📊 ${target.username}'s Rank`)
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: '🏆 Rank', value: `#${rank}`, inline: true },
          { name: '📈 Level', value: `${user.level}`, inline: true },
          { name: '⭐ Total XP', value: `${user.totalXp}`, inline: true },
          { name: '📊 Progress', value: `${progressBar}\n${xpProgress} / ${xpNeeded} XP`, inline: false },
        )
        .setFooter({ text: `Keep chatting to earn more XP!` })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (err) {
      console.error('Rank error:', err);
      interaction.editReply('❌ Something went wrong!');
    }
  },
};
