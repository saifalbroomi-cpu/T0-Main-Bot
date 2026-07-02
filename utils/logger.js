const { EmbedBuilder } = require('discord.js');

const LogType = {
  MOD: { color: 0xe74c3c, emoji: '🔨' },
  JOIN: { color: 0x2ecc71, emoji: '📥' },
  LEAVE: { color: 0xe67e22, emoji: '📤' },
  MESSAGE: { color: 0x3498db, emoji: '💬' },
  VOICE: { color: 0x9b59b6, emoji: '🎙️' },
  BOT: { color: 0x95a5a6, emoji: '🤖' },
};

async function sendLog(client, type, title, fields = [], description = null) {
  const logChannelId = process.env.LOG_CHANNEL_ID;
  if (!logChannelId) return;

  const channel = await client.channels.fetch(logChannelId).catch(() => null);
  if (!channel) return;

  const { color, emoji } = LogType[type] || LogType.BOT;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`${emoji} ${title}`)
    .setTimestamp()
    .setFooter({ text: 'Server Logs' });

  if (description) embed.setDescription(description);
  if (fields.length) embed.addFields(fields);

  await channel.send({ embeds: [embed] }).catch(console.error);
}

module.exports = { sendLog, LogType };
