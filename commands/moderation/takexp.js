const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const User = require('../../models/User');

function getXpForLevel(level) {
  return level * 100 + 100;
}

function getLevelFromXp(xp) {
  let level = 0;
  let totalXp = 0;
  while (totalXp + getXpForLevel(level) <= xp) {
    totalXp += getXpForLevel(level);
    level++;
  }
  return level;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('takexp')
    .setDescription('Take XP from a member')
    .addUserOption(opt => opt.setName('user').setDescription('User to take XP from').setRequired(true))
    .addIntegerOption(opt => opt.setName('amount').setDescription('Amount of XP to take').setRequired(true).setMinValue(1).setMaxValue(100000))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');

    await interaction.deferReply();

    try {
      let user = await User.findOne({ userId: target.id, guildId: interaction.guildId });

      if (!user) {
        return interaction.editReply(`❌ **${target.tag}** has no XP to take!`);
      }

      const oldLevel = user.level;

      // Don't go below 0
      user.totalXp = Math.max(0, user.totalXp - amount);
      user.xp = Math.max(0, user.xp - amount);

      const newLevel = getLevelFromXp(user.totalXp);
      user.level = newLevel;

      await user.save();

      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('⭐ XP Taken!')
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: '👤 User', value: `${target}`, inline: true },
          { name: '⭐ XP Taken', value: `-${amount}`, inline: true },
          { name: '📊 Total XP', value: `${user.totalXp}`, inline: true },
          { name: '📈 Level', value: `${newLevel}`, inline: true },
          { name: '🎖️ Moderator', value: `${interaction.user}`, inline: true },
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Send level down message if level decreased
      if (newLevel < oldLevel) {
        const embed2 = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle('📉 Level Down!')
          .setDescription(`${target} dropped to **Level ${newLevel}**!`)
          .setThumbnail(target.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: '📊 New Level', value: `${newLevel}`, inline: true },
            { name: '⭐ Total XP', value: `${user.totalXp}`, inline: true },
          )
          .setTimestamp();

        interaction.channel.send({ embeds: [embed2] });
      }

    } catch (err) {
      console.error('TakeXP error:', err);
      interaction.editReply('❌ Something went wrong!');
    }
  },
};
