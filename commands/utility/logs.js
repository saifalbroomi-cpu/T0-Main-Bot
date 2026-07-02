const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('Configure the logging system')
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Set log channels for each category')
        .addChannelOption(opt => opt.setName('messages').setDescription('Channel for message logs'))
        .addChannelOption(opt => opt.setName('members').setDescription('Channel for member join/leave logs'))
        .addChannelOption(opt => opt.setName('voice').setDescription('Channel for voice logs'))
        .addChannelOption(opt => opt.setName('roles').setDescription('Channel for role update logs'))
        .addChannelOption(opt => opt.setName('channels').setDescription('Channel for channel update logs'))
        .addChannelOption(opt => opt.setName('mod').setDescription('Channel for mod action logs'))
    )
    .addSubcommand(sub =>
      sub.setName('toggle')
        .setDescription('Toggle logging on or off')
    )
    .addSubcommand(sub =>
      sub.setName('events')
        .setDescription('Toggle specific log events')
        .addStringOption(opt =>
          opt.setName('event')
            .setDescription('Event to toggle')
            .setRequired(true)
            .addChoices(
              { name: '🗑️ Message Delete', value: 'messageDelete' },
              { name: '✏️ Message Edit', value: 'messageEdit' },
              { name: '👋 Member Join', value: 'memberJoin' },
              { name: '🚪 Member Leave', value: 'memberLeave' },
              { name: '🎭 Role Updates', value: 'roleUpdate' },
              { name: '📢 Channel Updates', value: 'channelUpdate' },
              { name: '🔊 Voice Join', value: 'voiceJoin' },
              { name: '🔇 Voice Leave', value: 'voiceLeave' },
              { name: '🔀 Voice Move', value: 'voiceMove' },
            )
        )
    )
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View current logging configuration')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ ephemeral: true });

    let config = await GuildConfig.findOne({ guildId: interaction.guildId });
    if (!config) {
      config = new GuildConfig({ guildId: interaction.guildId });
      await config.save();
    }

    if (sub === 'setup') {
      const messages = interaction.options.getChannel('messages');
      const members = interaction.options.getChannel('members');
      const voice = interaction.options.getChannel('voice');
      const roles = interaction.options.getChannel('roles');
      const channels = interaction.options.getChannel('channels');
      const mod = interaction.options.getChannel('mod');

      if (messages) config.logs.channels.messages = messages.id;
      if (members) config.logs.channels.members = members.id;
      if (voice) config.logs.channels.voice = voice.id;
      if (roles) config.logs.channels.roles = roles.id;
      if (channels) config.logs.channels.channels = channels.id;
      if (mod) config.logs.channels.mod = mod.id;

      config.logs.enabled = true;
      await config.save();

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('📋 Log Channels Updated!')
        .addFields(
          { name: '💬 Messages', value: messages ? `<#${messages.id}>` : 'Not changed', inline: true },
          { name: '👥 Members', value: members ? `<#${members.id}>` : 'Not changed', inline: true },
          { name: '🔊 Voice', value: voice ? `<#${voice.id}>` : 'Not changed', inline: true },
          { name: '🎭 Roles', value: roles ? `<#${roles.id}>` : 'Not changed', inline: true },
          { name: '📢 Channels', value: channels ? `<#${channels.id}>` : 'Not changed', inline: true },
          { name: '🔨 Mod', value: mod ? `<#${mod.id}>` : 'Not changed', inline: true },
        )
        .setFooter({ text: 'Logging is now enabled!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'toggle') {
      config.logs.enabled = !config.logs.enabled;
      await config.save();

      const embed = new EmbedBuilder()
        .setColor(config.logs.enabled ? 0x2ecc71 : 0xe74c3c)
        .setTitle(`📋 Logging ${config.logs.enabled ? 'Enabled ✅' : 'Disabled ❌'}`)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'events') {
      const event = interaction.options.getString('event');
      config.logs.events[event] = !config.logs.events[event];
      await config.save();

      const embed = new EmbedBuilder()
        .setColor(config.logs.events[event] ? 0x2ecc71 : 0xe74c3c)
        .setTitle('📋 Log Event Updated!')
        .addFields(
          { name: 'Event', value: event, inline: true },
          { name: 'Status', value: config.logs.events[event] ? '✅ Enabled' : '❌ Disabled', inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'status') {
      const ch = config.logs.channels;
      const ev = config.logs.events;

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('📋 Logging Configuration')
        .addFields(
          { name: '📢 Status', value: config.logs.enabled ? '✅ Enabled' : '❌ Disabled', inline: false },
          { name: '💬 Messages Channel', value: ch.messages ? `<#${ch.messages}>` : '❌ Not set', inline: true },
          { name: '👥 Members Channel', value: ch.members ? `<#${ch.members}>` : '❌ Not set', inline: true },
          { name: '🔊 Voice Channel', value: ch.voice ? `<#${ch.voice}>` : '❌ Not set', inline: true },
          { name: '🎭 Roles Channel', value: ch.roles ? `<#${ch.roles}>` : '❌ Not set', inline: true },
          { name: '📢 Channels Channel', value: ch.channels ? `<#${ch.channels}>` : '❌ Not set', inline: true },
          { name: '🔨 Mod Channel', value: ch.mod ? `<#${ch.mod}>` : '❌ Not set', inline: true },
          { name: '\u200b', value: '\u200b', inline: false },
          { name: '🗑️ Message Delete', value: ev.messageDelete ? '✅' : '❌', inline: true },
          { name: '✏️ Message Edit', value: ev.messageEdit ? '✅' : '❌', inline: true },
          { name: '👋 Member Join', value: ev.memberJoin ? '✅' : '❌', inline: true },
          { name: '🚪 Member Leave', value: ev.memberLeave ? '✅' : '❌', inline: true },
          { name: '🎭 Role Updates', value: ev.roleUpdate ? '✅' : '❌', inline: true },
          { name: '📢 Channel Updates', value: ev.channelUpdate ? '✅' : '❌', inline: true },
          { name: '🔊 Voice Join', value: ev.voiceJoin ? '✅' : '❌', inline: true },
          { name: '🔇 Voice Leave', value: ev.voiceLeave ? '✅' : '❌', inline: true },
          { name: '🔀 Voice Move', value: ev.voiceMove ? '✅' : '❌', inline: true },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
