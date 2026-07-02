const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildConfig = require('../../models/GuildConfig');
const TempVoice = require('../../models/TempVoice');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('vc')
    .setDescription('Temporary voice channel commands')
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Set up the temp voice system')
        .addChannelOption(opt => opt.setName('join_channel').setDescription('The "Join to Create" voice channel').setRequired(true))
        .addChannelOption(opt => opt.setName('category').setDescription('Category to create temp VCs in').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('rename')
        .setDescription('Rename your voice channel')
        .addStringOption(opt => opt.setName('name').setDescription('New name').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('lock')
        .setDescription('Lock your voice channel')
    )
    .addSubcommand(sub =>
      sub.setName('unlock')
        .setDescription('Unlock your voice channel')
    )
    .addSubcommand(sub =>
      sub.setName('limit')
        .setDescription('Set user limit for your voice channel')
        .addIntegerOption(opt => opt.setName('limit').setDescription('Max users (0 = unlimited)').setRequired(true).setMinValue(0).setMaxValue(99))
    )
    .addSubcommand(sub =>
      sub.setName('kick')
        .setDescription('Kick a user from your voice channel')
        .addUserOption(opt => opt.setName('user').setDescription('User to kick').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('claim')
        .setDescription('Claim ownership of an abandoned voice channel')
    )
    .addSubcommand(sub =>
      sub.setName('transfer')
        .setDescription('Transfer ownership of your voice channel')
        .addUserOption(opt => opt.setName('user').setDescription('User to transfer to').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('info')
        .setDescription('View info about your voice channel')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: '❌ You need **Manage Server** permission!', ephemeral: true });
      }

      const joinChannel = interaction.options.getChannel('join_channel');
      const category = interaction.options.getChannel('category');

      if (joinChannel.type !== ChannelType.GuildVoice) {
        return interaction.reply({ content: '❌ The join channel must be a voice channel!', ephemeral: true });
      }

      let config = await GuildConfig.findOne({ guildId: interaction.guildId });
      if (!config) config = new GuildConfig({ guildId: interaction.guildId });

      config.tempVoice = {
        enabled: true,
        joinChannelId: joinChannel.id,
        categoryId: category.id,
      };
      await config.save();

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('✅ Temp Voice Setup!')
        .addFields(
          { name: '🔊 Join Channel', value: `<#${joinChannel.id}>`, inline: true },
          { name: '📁 Category', value: category.name, inline: true },
        )
        .setDescription('Users who join the setup channel will automatically get their own voice channel!')
        .setTimestamp();

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // All other commands require being in a temp VC
    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel) {
      return interaction.reply({ content: '❌ You must be in a voice channel!', ephemeral: true });
    }

    const tempVc = await TempVoice.findOne({ channelId: voiceChannel.id, guildId: interaction.guildId });
    if (!tempVc) {
      return interaction.reply({ content: '❌ This is not a temporary voice channel!', ephemeral: true });
    }

    // Check ownership for most commands
    const isOwner = tempVc.ownerId === interaction.user.id;

    if (sub === 'rename') {
      if (!isOwner) return interaction.reply({ content: '❌ Only the channel owner can rename it!', ephemeral: true });
      const name = interaction.options.getString('name');
      await voiceChannel.setName(name);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`✅ Channel renamed to **${name}**!`)] });
    }

    if (sub === 'lock') {
      if (!isOwner) return interaction.reply({ content: '❌ Only the channel owner can lock it!', ephemeral: true });
      await voiceChannel.permissionOverwrites.edit(interaction.guild.id, { Connect: false });
      tempVc.locked = true;
      await tempVc.save();
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription('🔒 Voice channel locked!')] });
    }

    if (sub === 'unlock') {
      if (!isOwner) return interaction.reply({ content: '❌ Only the channel owner can unlock it!', ephemeral: true });
      await voiceChannel.permissionOverwrites.edit(interaction.guild.id, { Connect: null });
      tempVc.locked = false;
      await tempVc.save();
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription('🔓 Voice channel unlocked!')] });
    }

    if (sub === 'limit') {
      if (!isOwner) return interaction.reply({ content: '❌ Only the channel owner can set the limit!', ephemeral: true });
      const limit = interaction.options.getInteger('limit');
      await voiceChannel.setUserLimit(limit);
      tempVc.limit = limit;
      await tempVc.save();
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`✅ User limit set to **${limit === 0 ? 'unlimited' : limit}**!`)] });
    }

    if (sub === 'kick') {
      if (!isOwner) return interaction.reply({ content: '❌ Only the channel owner can kick users!', ephemeral: true });
      const target = interaction.options.getMember('user');
      if (!target.voice.channel || target.voice.channel.id !== voiceChannel.id) {
        return interaction.reply({ content: '❌ That user is not in your voice channel!', ephemeral: true });
      }
      await target.voice.disconnect();
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription(`✅ Kicked **${target.user.tag}** from the channel!`)] });
    }

    if (sub === 'claim') {
      const owner = interaction.guild.members.cache.get(tempVc.ownerId);
      if (owner?.voice?.channel?.id === voiceChannel.id) {
        return interaction.reply({ content: '❌ The owner is still in the channel!', ephemeral: true });
      }
      tempVc.ownerId = interaction.user.id;
      await tempVc.save();
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription('✅ You are now the owner of this channel!')] });
    }

    if (sub === 'transfer') {
      if (!isOwner) return interaction.reply({ content: '❌ Only the channel owner can transfer ownership!', ephemeral: true });
      const target = interaction.options.getMember('user');
      if (!target.voice.channel || target.voice.channel.id !== voiceChannel.id) {
        return interaction.reply({ content: '❌ That user is not in your voice channel!', ephemeral: true });
      }
      tempVc.ownerId = target.id;
      await tempVc.save();
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`✅ Transferred ownership to **${target.user.tag}**!`)] });
    }

    if (sub === 'info') {
      const owner = interaction.guild.members.cache.get(tempVc.ownerId);
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('🔊 Voice Channel Info')
        .addFields(
          { name: '👤 Owner', value: `<@${tempVc.ownerId}>`, inline: true },
          { name: '🔒 Locked', value: tempVc.locked ? 'Yes' : 'No', inline: true },
          { name: '👥 Limit', value: tempVc.limit === 0 ? 'Unlimited' : `${tempVc.limit}`, inline: true },
          { name: '👥 Members', value: `${voiceChannel.members.size}`, inline: true },
        )
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
