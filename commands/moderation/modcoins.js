const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const Economy = require('../../models/Economy');
const { syncEconomyStats } = require('../../utils/achievementManager');

async function getOrCreate(userId, guildId) {
  let user = await Economy.findOne({ userId, guildId });
  if (!user) {
    user = new Economy({ userId, guildId });
    await user.save();
  }
  return user;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('modcoins')
    .setDescription('Mod coin management')
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add coins to a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to add coins to').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to add').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove coins from a user')
        .addUserOption(opt => opt.setName('user').setDescription('User to remove coins from').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to remove').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('set')
        .setDescription('Set a user\'s coin balance')
        .addUserOption(opt => opt.setName('user').setDescription('User to set balance for').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to set').setRequired(true).setMinValue(0))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason'))
    )
    .addSubcommand(sub =>
      sub.setName('reset')
        .setDescription('Reset a user\'s entire economy profile')
        .addUserOption(opt => opt.setName('user').setDescription('User to reset').setRequired(true))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';

    await interaction.deferReply({ ephemeral: true });

    const user = await getOrCreate(target.id, interaction.guildId);

    if (sub === 'add') {
      const amount = interaction.options.getInteger('amount');
      user.balance += amount;
      await user.save();
      await syncEconomyStats(interaction.guild, target.id, interaction.channel);

      // DM the user
      const dmEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('🪙 Coins Added!')
        .addFields(
          { name: '💰 Amount', value: `+🪙 ${amount.toLocaleString()} coins`, inline: true },
          { name: '👛 New Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
          { name: '📋 Reason', value: reason, inline: false },
        )
        .setTimestamp();

      await target.send({ embeds: [dmEmbed] }).catch(() => {});

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('✅ Coins Added!')
        .addFields(
          { name: '👤 User', value: `${target}`, inline: true },
          { name: '💰 Added', value: `🪙 ${amount.toLocaleString()}`, inline: true },
          { name: '👛 New Balance', value: `🪙 ${user.balance.toLocaleString()}`, inline: true },
          { name: '📋 Reason', value: reason, inline: false },
          { name: '🎖️ Mod', value: `${interaction.user}`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'remove') {
      const amount = interaction.options.getInteger('amount');

      if (user.balance < amount) {
        return interaction.editReply(`❌ **${target.username}** only has 🪙 **${user.balance.toLocaleString()}** coins!`);
      }

      user.balance -= amount;
      await user.save();
      await syncEconomyStats(interaction.guild, target.id, interaction.channel);

      // DM the user
      const dmEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('🪙 Coins Removed!')
        .addFields(
          { name: '💰 Amount', value: `-🪙 ${amount.toLocaleString()} coins`, inline: true },
          { name: '👛 New Balance', value: `🪙 ${user.balance.toLocaleString()} coins`, inline: true },
          { name: '📋 Reason', value: reason, inline: false },
        )
        .setTimestamp();

      await target.send({ embeds: [dmEmbed] }).catch(() => {});

      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('✅ Coins Removed!')
        .addFields(
          { name: '👤 User', value: `${target}`, inline: true },
          { name: '💰 Removed', value: `🪙 ${amount.toLocaleString()}`, inline: true },
          { name: '👛 New Balance', value: `🪙 ${user.balance.toLocaleString()}`, inline: true },
          { name: '📋 Reason', value: reason, inline: false },
          { name: '🎖️ Mod', value: `${interaction.user}`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'set') {
      const amount = interaction.options.getInteger('amount');
      const oldBalance = user.balance;
      user.balance = amount;
      await user.save();
      await syncEconomyStats(interaction.guild, target.id, interaction.channel);

      const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('✅ Balance Set!')
        .addFields(
          { name: '👤 User', value: `${target}`, inline: true },
          { name: '💰 Old Balance', value: `🪙 ${oldBalance.toLocaleString()}`, inline: true },
          { name: '💰 New Balance', value: `🪙 ${amount.toLocaleString()}`, inline: true },
          { name: '📋 Reason', value: reason, inline: false },
          { name: '🎖️ Mod', value: `${interaction.user}`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'reset') {
      user.balance = 0;
      user.bank = 0;
      user.lastDaily = null;
      user.lastWork = null;
      user.lastRob = null;
      user.job = null;
      user.investments = [];
      user.inventory = [];
      await user.save();

      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('✅ Economy Profile Reset!')
        .setDescription(`**${target.username}**'s economy profile has been completely reset.`)
        .addFields(
          { name: '🎖️ Reset by', value: `${interaction.user}`, inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
