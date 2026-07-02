const CountingConfig = require('../models/CountingConfig');

function parseCount(content) {
  const match = String(content || '').trim().match(/^(-?\d+)/);
  if (!match) return null;
  return Number(match[1]);
}

async function notify(message, text) {
  const reply = await message.channel.send(text).catch(() => null);
  if (reply) setTimeout(() => reply.delete().catch(() => {}), 7000);
}

async function handleCountingMessage(message) {
  const config = await CountingConfig.findOne({ guildId: message.guild.id });
  if (!config?.enabled || config.channelId !== message.channel.id) return false;

  const number = parseCount(message.content);
  const expected = config.currentNumber + 1;

  if (number !== expected) {
    if (config.resetOnWrong) {
      config.currentNumber = 0;
      config.lastUserId = null;
      config.lastMessageId = null;
      await config.save();
    }

    if (config.deleteWrong) await message.delete().catch(() => {});
    await notify(message, `❌ ${message.author}, the next number is **${expected.toLocaleString()}**.${config.resetOnWrong ? ' The count has been reset to **0**.' : ''}`);
    return true;
  }

  if (!config.allowSameUserTwice && config.lastUserId === message.author.id) {
    if (config.resetOnWrong) {
      config.currentNumber = 0;
      config.lastUserId = null;
      config.lastMessageId = null;
      await config.save();
    }

    if (config.deleteWrong) await message.delete().catch(() => {});
    await notify(message, `❌ ${message.author}, you cannot count twice in a row.${config.resetOnWrong ? ' The count has been reset to **0**.' : ''}`);
    return true;
  }

  config.currentNumber = expected;
  config.highScore = Math.max(config.highScore || 0, expected);
  config.lastUserId = message.author.id;
  config.lastMessageId = message.id;
  await config.save();

  await message.react(config.successEmoji || '✅').catch(() => {});
  return true;
}

module.exports = { handleCountingMessage, parseCount };
