const { Events } = require('discord.js');
const { updateStats } = require('../utils/achievementManager');

const voiceSessions = new Map();

function sessionKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

async function addVoiceTime(state, startedAt) {
  const elapsedMs = Date.now() - startedAt;
  const minutes = Math.max(1, Math.floor(elapsedMs / 60000));
  await updateStats(state.guild, state.id, { inc: { voiceMinutes: minutes } }, null);
}

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState) {
    if (newState.member?.user?.bot || oldState.member?.user?.bot) return;
    if (oldState.channelId === newState.channelId) return;

    const key = sessionKey(newState.guild.id, newState.id);
    const existingStart = voiceSessions.get(key);

    try {
      if (oldState.channelId && existingStart) {
        await addVoiceTime(oldState, existingStart);
        voiceSessions.delete(key);
      }

      if (newState.channelId) {
        voiceSessions.set(key, Date.now());
      }
    } catch (err) {
      console.error('Voice achievement tracking error:', err);
    }
  },
};
