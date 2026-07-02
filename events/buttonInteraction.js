const { Events, EmbedBuilder } = require('discord.js');
const Giveaway = require('../models/Giveaway');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (!interaction.isButton()) return;

    // Giveaway enter button
    if (interaction.customId === 'giveaway_enter') {
      try {
        const giveaway = await Giveaway.findOne({
          messageId: interaction.message.id,
          ended: false,
        });

        if (!giveaway) {
          return interaction.reply({ content: '❌ This giveaway has ended!', ephemeral: true });
        }

        const userId = interaction.user.id;

        if (giveaway.participants.includes(userId)) {
          giveaway.participants = giveaway.participants.filter(id => id !== userId);
          await giveaway.save();

          const embed = interaction.message.embeds[0];
          const updatedEmbed = EmbedBuilder.from(embed)
            .spliceFields(1, 1, { name: '👥 Entries', value: `${giveaway.participants.length}`, inline: true });

          await interaction.message.edit({ embeds: [updatedEmbed] });
          return interaction.reply({ content: '❌ You left the giveaway!', ephemeral: true });
        }

        giveaway.participants.push(userId);
        await giveaway.save();

        const embed = interaction.message.embeds[0];
        const updatedEmbed = EmbedBuilder.from(embed)
          .spliceFields(1, 1, { name: '👥 Entries', value: `${giveaway.participants.length}`, inline: true });

        await interaction.message.edit({ embeds: [updatedEmbed] });
        return interaction.reply({ content: '🎉 You entered the giveaway! Good luck!', ephemeral: true });

      } catch (err) {
        console.error('Giveaway enter error:', err);
        return interaction.reply({ content: '❌ Something went wrong!', ephemeral: true });
      }
    }

    // Music buttons
    const guildQueue = client.musicQueues?.get(interaction.guildId);
    if (!guildQueue) return;

    if (!interaction.member.voice.channel) {
      return interaction.reply({ content: '❌ You must be in a voice channel!', ephemeral: true });
    }

    switch (interaction.customId) {
      case 'music_pause': {
        if (guildQueue.player.state.status === 'paused') {
          guildQueue.player.unpause();
          return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x1db954).setDescription('▶️ Resumed!')], ephemeral: true });
        } else {
          guildQueue.player.pause();
          return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xf39c12).setDescription('⏸️ Paused!')], ephemeral: true });
        }
      }
      case 'music_skip': {
        guildQueue.player.stop();
        return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x1db954).setDescription('⏭️ Skipped!')], ephemeral: true });
      }
      case 'music_stop': {
        guildQueue.songs = [];
        guildQueue.playing = false;
        guildQueue.player.stop();
        guildQueue.connection.destroy();
        client.musicQueues.delete(interaction.guildId);
        return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription('⏹️ Stopped!')], ephemeral: true });
      }
      case 'music_queue': {
        const songs = guildQueue.songs;
        const desc = songs.slice(0, 10).map((s, i) => `${i === 0 ? '🎵' : `\`${i}.\``} **${s.title}** — ${s.duration}`).join('\n');
        return interaction.reply({
          embeds: [new EmbedBuilder().setColor(0x1db954).setTitle('🎶 Queue').setDescription(desc || 'Empty').setFooter({ text: `${songs.length} song(s)` }).setTimestamp()],
          ephemeral: true,
        });
      }
    }
  },
};
