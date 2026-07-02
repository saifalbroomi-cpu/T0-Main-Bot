const { EmbedBuilder } = require('discord.js');
const ModCase = require('../models/ModCase');
const { sendLog } = require('./logger');

const ACTION_COLORS = {
  warn: 0xf1c40f,
  ban: 0xe74c3c,
  kick: 0xe67e22,
  timeout: 0x9b59b6,
  untimeout: 0x2ecc71,
  slowmode: 0x3498db,
  lock: 0xe74c3c,
  unlock: 0x2ecc71,
  note: 0x95a5a6,
};

async function nextCaseNumber(guildId) {
  const last = await ModCase.findOne({ guildId }).sort({ caseNumber: -1 }).lean();
  return (last?.caseNumber || 0) + 1;
}

async function createModCase(interaction, action, targetUser, reason, extra = {}) {
  const caseNumber = await nextCaseNumber(interaction.guildId);
  return ModCase.create({
    guildId: interaction.guildId,
    caseNumber,
    action,
    targetId: targetUser.id,
    targetTag: targetUser.tag || targetUser.username || 'Unknown User',
    moderatorId: interaction.user.id,
    moderatorTag: interaction.user.tag,
    reason: reason || 'No reason provided',
    durationMs: extra.durationMs || null,
    active: extra.active !== false,
    metadata: extra.metadata || {},
  });
}

function caseEmbed(modCase, title = null) {
  return new EmbedBuilder()
    .setColor(ACTION_COLORS[modCase.action] || 0x5865f2)
    .setTitle(title || `Moderation Case #${modCase.caseNumber}`)
    .addFields(
      { name: 'Action', value: modCase.action, inline: true },
      { name: 'Target', value: `${modCase.targetTag}\n${modCase.targetId}`, inline: true },
      { name: 'Moderator', value: `${modCase.moderatorTag}\n${modCase.moderatorId}`, inline: true },
      { name: 'Status', value: modCase.active ? 'Active' : 'Cleared', inline: true },
      { name: 'Reason', value: modCase.reason || 'No reason provided', inline: false },
    )
    .setFooter({ text: `Case #${modCase.caseNumber}` })
    .setTimestamp(modCase.createdAt || new Date());
}

async function sendModCaseLog(client, modCase, title) {
  await sendLog(client, 'MOD', title, [
    { name: 'Case', value: `#${modCase.caseNumber}`, inline: true },
    { name: 'Action', value: modCase.action, inline: true },
    { name: 'Target', value: `${modCase.targetTag} (${modCase.targetId})`, inline: true },
    { name: 'Moderator', value: modCase.moderatorTag, inline: true },
    { name: 'Reason', value: modCase.reason || 'No reason provided', inline: false },
  ]);
}

module.exports = { createModCase, caseEmbed, sendModCaseLog };
