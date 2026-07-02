const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const User = require('../../models/User');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Show the XP leaderboard for this server'),

  async execute(interaction) {
    await interaction.deferReply();

    try {
      const topUsers = await User.find({ guildId: interaction.guildId })
        .sort({ totalXp: -1 })
        .limit(10);

      if (!topUsers.length) {
        return interaction.editReply('❌ No one has earned XP yet!');
      }

      const description = await Promise.all(
        topUsers.map(async (user, i) => {
          const member = await interaction.guild.members.fetch(user.userId).catch(() => null);
          const name = member?.user?.username ?? 'Unknown User';
          const medal = MEDALS[i] ?? `\`#${i + 1}\``;
          return `${medal} **${name}** — Level ${user.level} • ${user.totalXp} XP`;
        })
      );

      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`🏆 ${interaction.guild.name} Leaderboard`)
        .setDescription(description.join('\n\n'))
        .setThumbnail(interaction.guild.iconURL({ size: 256 }))
        .setFooter({ text: 'Top 10 most active members' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (err) {
      console.error('Leaderboard error:', err);
      interaction.editReply('❌ Something went wrong!');
    }
  },
};
