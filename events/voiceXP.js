const { Events } = require('discord.js');
const User = require('../models/User');

const voiceSessions = new Map(); // userId -> joinedAt timestamp
const XP_PER_MINUTE = 10;
const AFK_CHECK_INTERVAL = 60000; // every 1 minute

function getXpForLevel(level) {
  return level * 100 + 100;
}

function getLevelFromXp(xp) {
  let level = 0;
  let totalXp = 0;
  while (totalXp + getXpForLevel(level) <= xp) {
    totalXp += getXpForLevel(level);
    level++;
  }
  return level;
}

async function giveVoiceXP(client) {
  for (const [userId, data] of voiceSessions.entries()) {
    const { guildId, channelId } = data;

    try {
      const guild = client.guilds.cache.get(guildId);
      if (!guild) continue;

      const channel = guild.channels.cache.get(channelId);
      if (!channel) continue;

      const member = guild.members.cache.get(userId);
      if (!member) continue;

      // Skip if alone, muted or deafened
      const otherMembers = channel.members.filter(m => !m.user.bot && m.id !== userId);
      if (otherMembers.size === 0) continue;
      if (member.voice.selfMute && member.voice.selfDeaf) continue;

      let user = await User.findOne({ userId, guildId });
      if (!user) {
        user = new User({
          userId,
          guildId,
          xp: 0,
          totalXp: 0,
          level: 0,
          lastMessage: new Date(0),
        });
      }

      const oldLevel = user.level;
      user.xp += XP_PER_MINUTE;
      user.totalXp += XP_PER_MINUTE;

      const newLevel = getLevelFromXp(user.totalXp);
      user.level = newLevel;

      await user.save();

      // Level up notification
      if (newLevel > oldLevel) {
        const levelUpChannelId = process.env.LEVELUP_CHANNEL_ID;
        const levelUpChannel = levelUpChannelId
          ? guild.channels.cache.get(levelUpChannelId)
          : channel;

        if (levelUpChannel) {
          const { EmbedBuilder } = require('discord.js');
          const embed = new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle('🎉 Level Up!')
            .setDescription(`${member} just reached **Level ${newLevel}** from voice chat!`)
            .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
            .addFields(
              { name: '📊 New Level', value: `${newLevel}`, inline: true },
              { name: '⭐ Total XP', value: `${user.totalXp}`, inline: true },
              { name: '🎙️ Source', value: 'Voice Chat', inline: true },
            )
            .setTimestamp();

          levelUpChannel.send({ embeds: [embed] });
        }
      }

    } catch (err) {
      console.error('Voice XP error:', err);
    }
  }
}

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState, client) {
    const userId = newState.member?.user?.id;
    if (!userId || newState.member?.user?.bot) return;

    const guildId = newState.guild.id;

    // User joined a voice channel
    if (!oldState.channel && newState.channel) {
      voiceSessions.set(userId, {
        guildId,
        channelId: newState.channel.id,
        joinedAt: Date.now(),
      });
      console.log(`🎙️ ${newState.member.user.tag} joined VC - tracking XP`);
    }

    // User switched channels
    if (oldState.channel && newState.channel && oldState.channel.id !== newState.channel.id) {
      const session = voiceSessions.get(userId);
      if (session) {
        session.channelId = newState.channel.id;
      }
    }

    // User left voice channel
    if (oldState.channel && !newState.channel) {
      voiceSessions.delete(userId);
      console.log(`🎙️ ${oldState.member.user.tag} left VC - stopped tracking XP`);
    }

    // Start interval if not already running
    if (!client._voiceXpInterval) {
      client._voiceXpInterval = setInterval(() => giveVoiceXP(client), AFK_CHECK_INTERVAL);
      console.log('✅ Voice XP interval started!');
    }
  },
};
