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
    .setName('givexp')
    .setDescription('Give XP to a member')
    .addUserOption(opt => opt.setName('user').setDescription('User to give XP to').setRequired(true))
    .addIntegerOption(opt => opt.setName('amount').setDescription('Amount of XP to give').setRequired(true).setMinValue(1).setMaxValue(100000))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const target = interaction.options.getUser('user');
    const amount = interaction.options.getInteger('amount');

    await interaction.deferReply();

    try {
      let user = await User.findOne({ userId: target.id, guildId: interaction.guildId });

      if (!user) {
        user = new User({
          userId: target.id,
          guildId: interaction.guildId,
          xp: 0,
          totalXp: 0,
          level: 0,
          lastMessage: new Date(0),
        });
      }

      const oldLevel = user.level;
      user.xp += amount;
      user.totalXp += amount;

      const newLevel = getLevelFromXp(user.totalXp);
      user.level = newLevel;

      await user.save();

      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('⭐ XP Given!')
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: '👤 User', value: `${target}`, inline: true },
          { name: '⭐ XP Given', value: `+${amount}`, inline: true },
          { name: '📊 Total XP', value: `${user.totalXp}`, inline: true },
          { name: '📈 Level', value: `${newLevel}`, inline: true },
          { name: '🎖️ Moderator', value: `${interaction.user}`, inline: true },
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Send level up message if leveled up
      if (newLevel > oldLevel) {
        const levelUpChannelId = process.env.LEVELUP_CHANNEL_ID;
        const levelUpChannel = levelUpChannelId
          ? interaction.guild.channels.cache.get(levelUpChannelId)
          : interaction.channel;

        const levelEmbed = new EmbedBuilder()
          .setColor(0xf1c40f)
          .setTitle('🎉 Level Up!')
          .setDescription(`${target} just reached **Level ${newLevel}**!`)
          .setThumbnail(target.displayAvatarURL({ size: 256 }))
          .addFields(
            { name: '📊 New Level', value: `${newLevel}`, inline: true },
            { name: '⭐ Total XP', value: `${user.totalXp}`, inline: true },
          )
          .setTimestamp();

        levelUpChannel?.send({ embeds: [levelEmbed] });
      }

    } catch (err) {
      console.error('GiveXP error:', err);
      interaction.editReply('❌ Something went wrong!');
    }
  },
};
