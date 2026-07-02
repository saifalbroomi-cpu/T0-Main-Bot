const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { setAfk } = require('../../utils/afkManager');

async function executeAfk(interaction) {
  const reason = interaction.options.getString('reason') || 'AFK';
  const afk = await setAfk(interaction.guildId, interaction.user.id, reason);

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('AFK Enabled')
    .setDescription(`${interaction.user}, I marked you as AFK.`)
    .addFields(
      { name: 'Reason', value: afk.reason, inline: false },
      { name: 'Since', value: `<t:${Math.floor(afk.since.getTime() / 1000)}:R>`, inline: true },
    )
    .setFooter({ text: 'Your AFK status will clear when you send a message.' })
    .setTimestamp();

  return interaction.reply({ embeds: [embed] });
}

function createAfkCommand(name, description) {
  return {
    data: new SlashCommandBuilder()
      .setName(name)
      .setDescription(description)
      .addStringOption(opt => opt.setName('reason').setDescription('Why are you AFK?').setMaxLength(200)),
    cooldown: 5,
    execute: executeAfk,
  };
}

module.exports = [
  createAfkCommand('afk', 'Set yourself as AFK'),
  createAfkCommand('away', 'Shortcut for /afk'),
];
