const { Events, EmbedBuilder } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const { createWelcomeImage, fillTemplate } = require('../utils/welcomeImage');
const { handleMemberLeave } = require('../utils/inviteTracker');
const { claimDuplicateShield } = require('../utils/duplicateShield');

function parseColor(hex, fallback) {
  const clean = String(hex || '').replace('#', '');
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

module.exports = {
  name: Events.GuildMemberRemove,
  async execute(member, client) {
    await handleMemberLeave(member).catch(error => console.error('Invite leave tracking failed:', error));

    const config = await GuildConfig.findOne({ guildId: member.guild.id }).catch(() => null);
    const leave = config?.leave;

    if (leave?.enabled && leave.channelId) {
      const channel = member.guild.channels.cache.get(leave.channelId);
      if (channel) {
        const shouldSendLeave = await claimDuplicateShield(`leave:${member.guild.id}:${member.id}:${channel.id}`);
        if (!shouldSendLeave) return;

        const content = fillTemplate(leave.message || 'Goodbye {username}! We will miss you.', member, 'leave');

        if (leave?.image?.enabled) {
          const attachment = await createWelcomeImage(member, leave.image, 'leave');
          await channel.send({ content, files: [attachment] }).catch(console.error);
        } else {
          const embed = new EmbedBuilder()
            .setColor(parseColor(leave?.image?.accentColor, 0xef4444))
            .setTitle(`👋 ${member.user.username} left ${member.guild.name}`)
            .setDescription(content)
            .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
            .setTimestamp();

          await channel.send({ embeds: [embed] }).catch(console.error);
        }
      }
    }
  },
};
