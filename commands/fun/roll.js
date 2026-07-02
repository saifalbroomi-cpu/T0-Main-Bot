const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roll')
    .setDescription('Roll dice or flip a coin')
    .addSubcommand(sub =>
      sub.setName('dice')
        .setDescription('Roll a dice')
        .addIntegerOption(opt => opt.setName('sides').setDescription('Number of sides (default 6)').setMinValue(2).setMaxValue(1000))
        .addIntegerOption(opt => opt.setName('count').setDescription('Number of dice (default 1)').setMinValue(1).setMaxValue(20))
    )
    .addSubcommand(sub =>
      sub.setName('coin')
        .setDescription('Flip a coin')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'coin') {
      const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
      const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`🪙 Coin Flip: **${result}**`)
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    const sides = interaction.options.getInteger('sides') ?? 6;
    const count = interaction.options.getInteger('count') ?? 1;
    const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
    const total = rolls.reduce((a, b) => a + b, 0);

    const embed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle(`🎲 Rolled ${count}d${sides}`)
      .addFields(
        { name: 'Results', value: rolls.join(', '), inline: true },
        { name: 'Total', value: `**${total}**`, inline: true },
      )
      .setTimestamp();

    interaction.reply({ embeds: [embed] });
  },
};
