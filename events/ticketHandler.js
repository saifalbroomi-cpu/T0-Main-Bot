const { Events, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const Ticket = require('../models/Ticket');
const { updateStats } = require('../utils/achievementManager');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {

    // Handle ticket creation from select menu
    if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_create') {
      await interaction.deferReply({ ephemeral: true });

      try {
        const category = interaction.values[0];
        const config = await GuildConfig.findOne({ guildId: interaction.guildId });

        if (!config?.tickets?.enabled) {
          return interaction.editReply('❌ Ticket system is not enabled!');
        }

        // Check if user already has an open ticket
        const existingTicket = await Ticket.findOne({
          guildId: interaction.guildId,
          userId: interaction.user.id,
          status: 'open',
        });

        if (existingTicket) {
          const existingChannel = await interaction.guild.channels.fetch(existingTicket.channelId).catch(() => null);
          if (existingChannel) {
            return interaction.editReply(`❌ You already have an open ticket! ${existingChannel}`);
          }

          existingTicket.status = 'closed';
          await existingTicket.save();
        }

        const ticketCount = await Ticket.countDocuments({ guildId: interaction.guildId });
        const ticketNumber = ticketCount + 1;

        const categoryLabels = {
          general: { label: 'General Support', emoji: '🔧' },
          appeal: { label: 'Ban Appeal', emoji: '🔨' },
          report: { label: 'Report Player', emoji: '🚨' },
          store: { label: 'Store Issue', emoji: '🛒' },
          hof: { label: 'HOF Application', emoji: '🏆' },
        };

        const categoryInfo = categoryLabels[category] || { label: category, emoji: '🎫' };

        // Create ticket channel
        const ticketChannel = await interaction.guild.channels.create({
          name: `ticket-${ticketNumber}-${interaction.user.username}`,
          type: ChannelType.GuildText,
          parent: config.tickets.categoryId,
          permissionOverwrites: [
            {
              id: interaction.guild.id,
              deny: [PermissionFlagsBits.ViewChannel],
            },
            {
              id: interaction.user.id,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
            },
            {
              id: config.tickets.staffRoleId,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
            },
            {
              id: client.user.id,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels],
            },
          ],
        });

        // Save ticket to DB
        const ticket = new Ticket({
          guildId: interaction.guildId,
          channelId: ticketChannel.id,
          userId: interaction.user.id,
          ticketNumber,
          category,
          status: 'open',
        });
        await ticket.save();
        await updateStats(interaction.guild, interaction.user.id, { inc: { ticketsOpened: 1 } }, ticketChannel);

        // Send ticket embed
        const embed = new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle(`${categoryInfo.emoji} ${categoryInfo.label} — Ticket #${ticketNumber}`)
          .setDescription(`Hello ${interaction.user}! 👋\n\nThank you for opening a ticket. Please describe your issue in detail and a staff member will assist you shortly.\n\n⏰ **Please be patient** — our team will respond as soon as possible.`)
          .addFields(
            { name: '👤 Opened by', value: `${interaction.user.tag}`, inline: true },
            { name: '📋 Category', value: `${categoryInfo.emoji} ${categoryInfo.label}`, inline: true },
            { name: '🎫 Ticket', value: `#${ticketNumber}`, inline: true },
          )
          .setFooter({ text: 'Use the buttons below to manage this ticket' })
          .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('ticket_close')
            .setLabel('Close Ticket')
            .setEmoji('🔒')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId('ticket_claim')
            .setLabel('Claim')
            .setEmoji('✋')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId('ticket_delete')
            .setLabel('Delete')
            .setEmoji('🗑️')
            .setStyle(ButtonStyle.Secondary),
        );

        await ticketChannel.send({
          content: `${interaction.user} <@&${config.tickets.staffRoleId}>`,
          embeds: [embed],
          components: [row],
        });

        return interaction.editReply(`✅ Your ticket has been created! <#${ticketChannel.id}>`);

      } catch (err) {
        console.error('Ticket creation error:', err);
        return interaction.editReply('❌ Failed to create ticket: ' + err.message);
      }
    }

    // Handle ticket buttons
    if (interaction.isButton()) {

      if (interaction.customId === 'ticket_close') {
        await interaction.deferReply();
        try {
          const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
          if (!ticket) return interaction.editReply('❌ This is not an active ticket!');

          const config = await GuildConfig.findOne({ guildId: interaction.guildId });
          const messages = await interaction.channel.messages.fetch({ limit: 100 });
          ticket.transcript = messages.reverse().map(m => ({
            author: m.author.tag,
            content: m.content || '[embed/attachment]',
            timestamp: m.createdAt,
          }));
          ticket.status = 'closed';
          await ticket.save();
          await updateStats(interaction.guild, interaction.user.id, { inc: { ticketsHelped: 1 } }, interaction.channel);

          let transcriptSent = false;
          if (config?.tickets?.transcriptChannelId) {
            const transcriptChannel = await interaction.guild.channels.fetch(config.tickets.transcriptChannelId).catch(() => null);
            if (transcriptChannel?.isTextBased()) {
              const transcriptEmbed = new EmbedBuilder()
                .setColor(0x95a5a6)
                .setTitle(`📝 Ticket #${ticket.ticketNumber} Transcript`)
                .addFields(
                  { name: '👤 Opened by', value: `<@${ticket.userId}>`, inline: true },
                  { name: '📋 Category', value: ticket.category, inline: true },
                  { name: '🔒 Closed by', value: `${interaction.user.tag}`, inline: true },
                  { name: '📝 Messages', value: `${ticket.transcript.length}`, inline: true },
                )
                .setTimestamp();

              const transcriptText = ticket.transcript
                .map(m => `[${new Date(m.timestamp).toLocaleString()}] ${m.author}: ${m.content}`)
                .join('\n');

              const buffer = Buffer.from(transcriptText, 'utf-8');
              await transcriptChannel.send({
                embeds: [transcriptEmbed],
                files: [{ attachment: buffer, name: `ticket-${ticket.ticketNumber}.txt` }],
              });
              transcriptSent = true;
            }
          }

          const transcriptNote = transcriptSent ? ' Transcript sent.' : ' ⚠️ Transcript channel was not found or is not configured.';
          await interaction.editReply(`🔒 Ticket closed!${transcriptNote} Channel will be deleted in 5 seconds...`);
          setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);

        } catch (err) {
          console.error('Ticket close error:', err);
          interaction.editReply('❌ Error closing ticket: ' + err.message);
        }
      }

      if (interaction.customId === 'ticket_claim') {
        try {
          const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
          if (!ticket) return interaction.reply({ content: '❌ This is not an active ticket!', ephemeral: true });

          const config = await GuildConfig.findOne({ guildId: interaction.guildId });
          const hasStaffRole = interaction.member.roles.cache.has(config?.tickets?.staffRoleId);
          if (!hasStaffRole && !interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return interaction.reply({ content: '❌ Only staff can claim tickets!', ephemeral: true });
          }

          ticket.claimedBy = interaction.user.id;
          await ticket.save();
          await updateStats(interaction.guild, interaction.user.id, { inc: { ticketsHelped: 1 } }, interaction.channel);

          const embed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setDescription(`✅ Ticket claimed by ${interaction.user}!`)
            .setTimestamp();

          await interaction.reply({ embeds: [embed] });
          await interaction.channel.setTopic(`Claimed by ${interaction.user.tag}`);

        } catch (err) {
          console.error('Ticket claim error:', err);
          interaction.reply({ content: '❌ Error: ' + err.message, ephemeral: true });
        }
      }

      if (interaction.customId === 'ticket_delete') {
        try {
          const config = await GuildConfig.findOne({ guildId: interaction.guildId });
          const hasStaffRole = interaction.member.roles.cache.has(config?.tickets?.staffRoleId);
          if (!hasStaffRole && !interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return interaction.reply({ content: '❌ Only staff can delete tickets!', ephemeral: true });
          }

          await Ticket.updateOne(
            { channelId: interaction.channel.id, status: 'open' },
            { $set: { status: 'closed' } }
          );

          await interaction.reply('🗑️ Deleting ticket in 3 seconds...');
          setTimeout(() => interaction.channel.delete().catch(() => {}), 3000);

        } catch (err) {
          console.error('Ticket delete error:', err);
          interaction.reply({ content: '❌ Error: ' + err.message, ephemeral: true });
        }
      }
    }
  },
};
