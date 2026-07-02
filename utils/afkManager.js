const AfkStatus = require('../models/AfkStatus');
const { claimDuplicateShield } = require('./duplicateShield');

function trimReason(reason) {
  const text = String(reason || 'AFK').trim();
  return text.length > 200 ? `${text.slice(0, 197)}...` : text;
}

async function setAfk(guildId, userId, reason) {
  return AfkStatus.findOneAndUpdate(
    { guildId, userId },
    { guildId, userId, reason: trimReason(reason), since: new Date() },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

async function clearAfk(guildId, userId) {
  return AfkStatus.findOneAndDelete({ guildId, userId });
}

async function getAfk(guildId, userId) {
  return AfkStatus.findOne({ guildId, userId });
}

async function handleAfkMessage(message) {
  if (!message.guild || message.author.bot) return;

  const ownAfk = await clearAfk(message.guild.id, message.author.id);
  if (ownAfk) {
    const claimed = await claimDuplicateShield(`afk-clear:${message.guild.id}:${message.author.id}:${message.id}`, 60000);
    if (claimed) {
      await message.reply({
        content: `Welcome back ${message.author}. I removed your AFK status.`,
        allowedMentions: { users: [message.author.id], repliedUser: false },
      }).catch(() => {});
    }
  }

  const mentionedIds = [...new Set(message.mentions.users.map(user => user.id))]
    .filter(userId => userId !== message.author.id);
  if (!mentionedIds.length) return;

  const afkUsers = await AfkStatus.find({ guildId: message.guild.id, userId: { $in: mentionedIds } });
  if (!afkUsers.length) return;

  const replyKey = `afk-mention:${message.guild.id}:${message.channel.id}:${message.id}:${afkUsers.map(status => status.userId).sort().join(',')}`;
  const claimed = await claimDuplicateShield(replyKey, 60000);
  if (!claimed) return;

  const lines = afkUsers.slice(0, 5).map(status => {
    const since = Math.floor(status.since.getTime() / 1000);
    return `<@${status.userId}> is AFK: **${status.reason}** - since <t:${since}:R>`;
  });

  await message.reply({
    content: lines.join('\n'),
    allowedMentions: { users: [], repliedUser: false },
  }).catch(() => {});
}

module.exports = {
  setAfk,
  clearAfk,
  getAfk,
  handleAfkMessage,
};
