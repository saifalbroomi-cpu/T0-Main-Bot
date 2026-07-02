const { EmbedBuilder } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');

let shuttingDown = false;

function getErrorText(err) {
  return [
    err?.message,
    err?.rawError?.message,
    err?.cause?.message,
    typeof err === 'string' ? err : '',
  ].filter(Boolean).join(' ').toLowerCase();
}

function isDiscordInteractionStateError(err) {
  const text = getErrorText(err);
  return err?.code === 40060
    || err?.code === 10062
    || err?.rawError?.code === 40060
    || err?.rawError?.code === 10062
    || text.includes('interaction has already been acknowledged')
    || text.includes('unknown interaction');
}

function buildStatusEmbed(client, status, reason) {
  const online = status === 'online';
  return new EmbedBuilder()
    .setColor(online ? 0x2ecc71 : 0xe74c3c)
    .setTitle(online ? 'T-0 is online' : 'T-0 is offline')
    .setDescription(reason || (online ? 'Bot started successfully.' : 'Bot is shutting down or disconnected.'))
    .addFields(
      { name: 'Bot', value: client.user?.tag || 'T-0', inline: true },
      { name: 'Time', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true },
    )
    .setTimestamp();
}

async function sendBotStatus(client, status, reason) {
  const configs = await GuildConfig.find({ 'botStatusLog.enabled': true, 'botStatusLog.channelId': { $ne: null } });

  for (const config of configs) {
    const guild = client.guilds.cache.get(config.guildId);
    if (!guild) continue;

    const channel = await guild.channels.fetch(config.botStatusLog.channelId).catch(() => null);
    if (!channel?.isTextBased()) continue;

    await channel.send({ embeds: [buildStatusEmbed(client, status, reason)] }).catch(() => {});
  }
}

function setupShutdownStatusLogs(client) {
  async function shutdown(reason) {
    if (shuttingDown) return;
    shuttingDown = true;

    await sendBotStatus(client, 'offline', reason).catch(() => {});
    setTimeout(() => process.exit(0), 1500).unref();
  }

  process.once('SIGINT', () => shutdown('Bot received a stop signal.'));
  process.once('SIGTERM', () => shutdown('Bot is restarting or Railway is stopping the service.'));

  process.on('uncaughtException', async err => {
    if (isDiscordInteractionStateError(err)) {
      console.warn('Ignored Discord interaction state error:', err.message || err);
      return;
    }

    console.error('Uncaught exception:', err);
    await sendBotStatus(client, 'offline', `Bot crashed: ${err.message}`).catch(() => {});
    process.exit(1);
  });

  process.on('unhandledRejection', reason => {
    if (isDiscordInteractionStateError(reason)) {
      console.warn('Ignored Discord interaction state rejection:', reason?.message || reason);
      return;
    }

    console.error('Unhandled rejection:', reason);
  });

  client.on('shardDisconnect', event => {
    sendBotStatus(client, 'offline', `Discord connection disconnected. Code: ${event?.code || 'unknown'}`).catch(() => {});
  });
}

module.exports = {
  sendBotStatus,
  setupShutdownStatusLogs,
};
