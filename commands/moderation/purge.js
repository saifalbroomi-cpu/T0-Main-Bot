const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Delete multiple messages at once')
    .addIntegerOption(opt =>
      opt.setName('amount').setDescription('Number of messages to delete (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)
    )
    .addUserOption(opt => opt.setName('user').setDescription('Only delete messages from this user'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    const amount = interaction.options.getInteger('amount');
    const targetUser = interaction.options.getUser('user');

    await interaction.deferReply({ ephemeral: true });

    let messages = await interaction.channel.messages.fetch({ limit: 100 });

    if (targetUser) {
      messages = messages.filter(m => m.author.id === targetUser.id);
    }

    // Only keep requested amount, filter out messages older than 14 days
    const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const toDelete = [...messages.values()]
      .filter(m => m.createdTimestamp > twoWeeksAgo)
      .slice(0, amount);

    if (!toDelete.length) {
      return interaction.editReply('❌ No eligible messages found (messages must be under 14 days old).');
    }

    const deleted = await interaction.channel.bulkDelete(toDelete, true);

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setDescription(`🗑️ Deleted **${deleted.size}** message(s)${targetUser ? ` from ${targetUser.tag}` : ''}.`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
    await sendLog(interaction.client, 'MOD', 'Messages Purged', [
      { name: 'Channel', value: `<#${interaction.channel.id}>`, inline: true },
      { name: 'Count', value: `${deleted.size}`, inline: true },
      { name: 'Moderator', value: interaction.user.tag, inline: true },
    ]);
  },
};
