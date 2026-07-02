const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');
const Ticket = require('../../models/Ticket');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Ticket system commands')
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Set up the ticket system')
        .addChannelOption(opt => opt.setName('panel_channel').setDescription('Channel to send the ticket panel').setRequired(true))
        .addRoleOption(opt => opt.setName('staff_role').setDescription('Role that can see tickets').setRequired(true))
        .addChannelOption(opt => opt.setName('category').setDescription('Category to create ticket channels in').setRequired(true))
        .addChannelOption(opt => opt.setName('transcript_channel').setDescription('Channel to send transcripts').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('close').setDescription('Close the current ticket'))
    .addSubcommand(sub => sub.setName('claim').setDescription('Claim the current ticket'))
    .addSubcommand(sub => sub.setName('unclaim').setDescription('Unclaim the current ticket'))
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add a user to the current ticket')
        .addUserOption(opt => opt.setName('user').setDescription('User to add').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove a user from the current ticket')
        .addUserOption(opt => opt.setName('user').setDescription('User to remove').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('edit')
        .setDescription('Edit the ticket panel')
        .addStringOption(opt =>
          opt.setName('setting').setDescription('What to edit').setRequired(true)
            .addChoices(
              { name: '🎨 Panel Color', value: 'color' },
              { name: '📝 Panel Title', value: 'title' },
              { name: '📄 Panel Description', value: 'description' },
              { name: '➕ Add Category', value: 'add_category' },
              { name: '➖ Remove Category', value: 'remove_category' },
              { name: '📋 List Categories', value: 'list_categories' },
            )
        )
        .addStringOption(opt => opt.setName('value').setDescription('New value'))
        .addStringOption(opt => opt.setName('emoji').setDescription('Emoji for new category'))
        .addStringOption(opt => opt.setName('category_description').setDescription('Description for new category'))
    )
    .addSubcommand(sub => sub.setName('panel').setDescription('Resend the ticket panel'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      await interaction.deferReply({ ephemeral: true });
      const panelChannel = interaction.options.getChannel('panel_channel');
      const staffRole = interaction.options.getRole('staff_role');
      const category = interaction.options.getChannel('category');
      const transcriptChannel = interaction.options.getChannel('transcript_channel');

      let config = await GuildConfig.findOne({ guildId: interaction.guildId });
      if (!config) config = new GuildConfig({ guildId: interaction.guildId });

      config.tickets = {
        enabled: true,
        categoryId: category.id,
        staffRoleId: staffRole.id,
        transcriptChannelId: transcriptChannel.id,
        panelChannelId: panelChannel.id,
        color: '#5865F2',
        title: '🎫 Support Tickets',
        description: 'Need help? Open a ticket by selecting a category below!\n\nOur staff team will assist you as soon as possible.',
        categories: [
          { id: 'general', label: 'General Support', emoji: '🔧', description: 'Get help with general issues' },
          { id: 'appeal', label: 'Ban Appeal', emoji: '🔨', description: 'Appeal a ban or punishment' },
          { id: 'report', label: 'Report Player', emoji: '🚨', description: 'Report a rule-breaking player' },
          { id: 'store', label: 'Store Issue', emoji: '🛒', description: 'Issues with purchases or store' },
          { id: 'hof', label: 'HOF Application', emoji: '🏆', description: 'Apply for Hall of Fame' },
        ],
      };
      await config.save();

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('🎫 Support Tickets')
        .setDescription('Need help? Open a ticket by selecting a category below!\n\nOur staff team will assist you as soon as possible.')
        .addFields(
          { name: '🔧 General Support', value: 'Get help with general issues', inline: true },
          { name: '🔨 Ban Appeal', value: 'Appeal a ban or punishment', inline: true },
          { name: '🚨 Report Player', value: 'Report a rule-breaking player', inline: true },
          { name: '🛒 Store Issue', value: 'Issues with purchases', inline: true },
          { name: '🏆 HOF Application', value: 'Apply for Hall of Fame', inline: true },
        )
        .setFooter({ text: `${interaction.guild.name} • Support System` })
        .setTimestamp();

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('ticket_create')
        .setPlaceholder('What do you need help with?')
        .addOptions([
          { label: 'General Support', description: 'Get help with general issues', emoji: '🔧', value: 'general' },
          { label: 'Ban Appeal', description: 'Appeal a ban or punishment', emoji: '🔨', value: 'appeal' },
          { label: 'Report Player', description: 'Report a rule-breaking player', emoji: '🚨', value: 'report' },
          { label: 'Store Issue', description: 'Issues with purchases or store', emoji: '🛒', value: 'store' },
          { label: 'HOF Application', description: 'Apply for Hall of Fame', emoji: '🏆', value: 'hof' },
        ]);

      const row = new ActionRowBuilder().addComponents(selectMenu);
      await panelChannel.send({ embeds: [embed], components: [row] });
      return interaction.editReply('✅ Ticket system set up successfully!');
    }

    if (sub === 'close') {
      await interaction.deferReply();
      const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
      if (!ticket) return interaction.editReply('❌ This is not an active ticket channel!');

      const config = await GuildConfig.findOne({ guildId: interaction.guildId });
      const messages = await interaction.channel.messages.fetch({ limit: 100 });
      ticket.transcript = messages.reverse().map(m => ({
        author: m.author.tag,
        content: m.content || '[embed/attachment]',
        timestamp: m.createdAt,
      }));
      ticket.status = 'closed';
      await ticket.save();

      if (config?.tickets?.transcriptChannelId) {
        const transcriptChannel = interaction.guild.channels.cache.get(config.tickets.transcriptChannelId);
        if (transcriptChannel) {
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
        }
      }

      await interaction.editReply('🔒 Ticket closed! Channel will be deleted in 5 seconds...');
      setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
    }

    if (sub === 'claim') {
      const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
      if (!ticket) return interaction.reply({ content: '❌ This is not an active ticket!', ephemeral: true });

      const config = await GuildConfig.findOne({ guildId: interaction.guildId });
      const hasStaffRole = interaction.member.roles.cache.has(config?.tickets?.staffRoleId);
      if (!hasStaffRole && !interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: '❌ Only staff can claim tickets!', ephemeral: true });
      }

      ticket.claimedBy = interaction.user.id;
      await ticket.save();

      const embed = new EmbedBuilder().setColor(0x2ecc71).setDescription(`✅ Ticket claimed by ${interaction.user}!`).setTimestamp();
      await interaction.reply({ embeds: [embed] });
      await interaction.channel.setTopic(`Claimed by ${interaction.user.tag}`);
    }

    if (sub === 'unclaim') {
      const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
      if (!ticket) return interaction.reply({ content: '❌ This is not an active ticket!', ephemeral: true });

      ticket.claimedBy = null;
      await ticket.save();

      const embed = new EmbedBuilder().setColor(0xf39c12).setDescription(`🔓 Ticket unclaimed by ${interaction.user}!`).setTimestamp();
      await interaction.reply({ embeds: [embed] });
      await interaction.channel.setTopic('Unclaimed');
    }

    if (sub === 'add') {
      const target = interaction.options.getUser('user');
      const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
      if (!ticket) return interaction.reply({ content: '❌ This is not an active ticket!', ephemeral: true });

      await interaction.channel.permissionOverwrites.create(target.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`✅ Added ${target} to the ticket!`)] });
    }

    if (sub === 'remove') {
      const target = interaction.options.getUser('user');
      const ticket = await Ticket.findOne({ channelId: interaction.channel.id, status: 'open' });
      if (!ticket) return interaction.reply({ content: '❌ This is not an active ticket!', ephemeral: true });

      await interaction.channel.permissionOverwrites.delete(target.id);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription(`✅ Removed ${target} from the ticket!`)] });
    }

    if (sub === 'edit') {
      await interaction.deferReply({ ephemeral: true });
      const setting = interaction.options.getString('setting');
      const value = interaction.options.getString('value');

      let config = await GuildConfig.findOne({ guildId: interaction.guildId });
      if (!config?.tickets?.enabled) return interaction.editReply('❌ Ticket system not set up!');

      if (setting === 'color') {
        if (!value) return interaction.editReply('❌ Please provide a hex color e.g. `#5865F2`');
        config.tickets.color = value;
        await config.save();
        return interaction.editReply(`✅ Panel color updated to **${value}**!`);
      }

      if (setting === 'title') {
        if (!value) return interaction.editReply('❌ Please provide a title!');
        config.tickets.title = value;
        await config.save();
        return interaction.editReply(`✅ Panel title updated to **${value}**!`);
      }

      if (setting === 'description') {
        if (!value) return interaction.editReply('❌ Please provide a description!');
        config.tickets.description = value;
        await config.save();
        return interaction.editReply(`✅ Panel description updated!`);
      }

      if (setting === 'add_category') {
        if (!value) return interaction.editReply('❌ Please provide a category name!');
        const emoji = interaction.options.getString('emoji') || '🎫';
        const desc = interaction.options.getString('category_description') || 'No description';
        const id = value.toLowerCase().replace(/\s+/g, '_');

        if (config.tickets.categories.length >= 25) return interaction.editReply('❌ Maximum 25 categories!');

        config.tickets.categories.push({ id, label: value, emoji, description: desc });
        await config.save();
        return interaction.editReply(`✅ Added category **${emoji} ${value}**!`);
      }

      if (setting === 'remove_category') {
        if (!value) return interaction.editReply('❌ Please provide the category name to remove!');
        const before = config.tickets.categories.length;
        config.tickets.categories = config.tickets.categories.filter(c =>
          c.label.toLowerCase() !== value.toLowerCase() && c.id !== value.toLowerCase()
        );
        if (config.tickets.categories.length === before) return interaction.editReply(`❌ Category **${value}** not found!`);
        await config.save();
        return interaction.editReply(`✅ Removed category **${value}**!`);
      }

      if (setting === 'list_categories') {
        const cats = config.tickets.categories;
        const embed = new EmbedBuilder()
          .setColor(0x5865f2)
          .setTitle('🎫 Ticket Categories')
          .setDescription(cats.length
            ? cats.map((c, i) => `\`${i + 1}.\` ${c.emoji} **${c.label}** — ${c.description}`).join('\n')
            : 'No categories set!')
          .setTimestamp();
        return interaction.editReply({ embeds: [embed] });
      }
    }

    if (sub === 'panel') {
      await interaction.deferReply({ ephemeral: true });
      const config = await GuildConfig.findOne({ guildId: interaction.guildId });
      if (!config?.tickets?.enabled) return interaction.editReply('❌ Ticket system not set up!');

      const panelChannel = interaction.guild.channels.cache.get(config.tickets.panelChannelId);
      if (!panelChannel) return interaction.editReply('❌ Panel channel not found!');

      const color = config.tickets.color ? parseInt(config.tickets.color.replace('#', ''), 16) : 0x5865f2;
      const title = config.tickets.title || '🎫 Support Tickets';
      const description = config.tickets.description || 'Need help? Open a ticket by selecting a category below!';

      const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(description)
        .setFooter({ text: `${interaction.guild.name} • Support System` })
        .setTimestamp();

      const cats = config.tickets.categories;
      if (cats.length) {
        embed.addFields(cats.map(c => ({ name: `${c.emoji} ${c.label}`, value: c.description, inline: true })));
      }

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('ticket_create')
        .setPlaceholder('What do you need help with?')
        .addOptions(cats.map(c => ({
          label: c.label,
          description: c.description,
          emoji: c.emoji,
          value: c.id,
        })));

      const row = new ActionRowBuilder().addComponents(selectMenu);
      await panelChannel.send({ embeds: [embed], components: [row] });
      return interaction.editReply('✅ Panel sent!');
    }
  },
};
