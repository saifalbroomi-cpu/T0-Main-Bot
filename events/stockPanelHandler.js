const { Events } = require('discord.js');
const { getNextStockUpdateTimestamp } = require('../utils/stockEngine');
const { buildStockMovementsEmbed } = require('../utils/stockMarketPanel');

function getRequestedPage(customId) {
  if (customId.startsWith('stock_recent_page:')) {
    return Number(customId.split(':')[1]) || 0;
  }

  if (customId.startsWith('stock_recent_prev:') || customId.startsWith('stock_recent_next:')) {
    return Number(customId.split(':')[2]) || 0;
  }

  return null;
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    if (!interaction.isButton()) return;

    const page = getRequestedPage(interaction.customId);
    if (page === null) return;

    const panel = await buildStockMovementsEmbed(
      interaction.guildId,
      getNextStockUpdateTimestamp(),
      page,
    );

    await interaction.update({
      embeds: [panel.embed],
      components: panel.components,
    });
  },
};
