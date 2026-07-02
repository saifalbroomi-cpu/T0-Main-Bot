const { EmbedBuilder } = require('discord.js');
const CustomCommand = require('../models/CustomCommand');

const cooldowns = new Map();

function normalizeName(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '').slice(0, 32);
}

function parseColor(hex, fallback = 0x5865f2) {
  const clean = String(hex || '').replace('#', '');
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function hasAllowedRole(member, command) {
  const roles = command.allowedRoleIds || [];
  if (!roles.length) return true;
  return roles.some(roleId => member.roles.cache.has(roleId));
}

function inAllowedChannel(channelId, command) {
  const channels = command.allowedChannelIds || [];
  if (!channels.length) return true;
  return channels.includes(channelId);
}

function getCooldownKey(guildId, commandName, userId) {
  return `${guildId}:${commandName}:${userId}`;
}

function checkCooldown(command, guildId, userId) {
  const seconds = Math.max(0, Number(command.cooldownSeconds) || 0);
  if (!seconds) return 0;

  const key = getCooldownKey(guildId, command.name, userId);
  const now = Date.now();
  const readyAt = cooldowns.get(key) || 0;
  if (readyAt > now) return Math.ceil((readyAt - now) / 1000);

  cooldowns.set(key, now + seconds * 1000);
  return 0;
}

function fillTemplate(text, context) {
  return String(text || '')
    .replaceAll('{user}', `${context.userMention}`)
    .replaceAll('{username}', context.username)
    .replaceAll('{server}', context.guildName)
    .replaceAll('{channel}', `${context.channelMention}`)
    .replaceAll('{args}', context.args || '')
    .replaceAll('{target}', context.targetMention || context.userMention)
    .slice(0, 4000);
}

function buildPayload(command, context) {
  if (command.responseType === 'embed') {
    const embed = new EmbedBuilder()
      .setColor(parseColor(command.embed?.color))
      .setTimestamp();

    const title = fillTemplate(command.embed?.title, context).slice(0, 256);
    const description = fillTemplate(command.embed?.description || command.response, context).slice(0, 4096);
    const imageUrl = fillTemplate(command.embed?.imageUrl, context).slice(0, 500);
    const footer = fillTemplate(command.embed?.footer, context).slice(0, 2048);

    if (title) embed.setTitle(title);
    if (description) embed.setDescription(description);
    if (imageUrl) embed.setImage(imageUrl);
    if (footer) embed.setFooter({ text: footer });

    return { embeds: [embed] };
  }

  return { content: fillTemplate(command.response, context).slice(0, 2000) || 'This custom command has no response yet.' };
}

async function runCustomCommand(command, source, options = {}) {
  if (!command?.enabled) return false;

  const member = source.member;
  const guild = source.guild;
  const channel = source.channel;
  const user = source.user || source.author;

  if (!guild || !channel || !user || !member) return false;
  if (!inAllowedChannel(channel.id, command)) {
    const text = 'This custom command cannot be used in this channel.';
    if (source.reply) await source.reply({ content: text, ephemeral: true }).catch(() => {});
    return true;
  }

  if (!hasAllowedRole(member, command)) {
    const text = 'You do not have permission to use this custom command.';
    if (source.reply) await source.reply({ content: text, ephemeral: true }).catch(() => {});
    return true;
  }

  const remaining = checkCooldown(command, guild.id, user.id);
  if (remaining > 0) {
    const text = `That custom command is on cooldown. Try again in ${remaining}s.`;
    if (source.reply) await source.reply({ content: text, ephemeral: true }).catch(() => {});
    return true;
  }

  const target = options.target || user;
  const context = {
    userMention: `<@${user.id}>`,
    username: user.username,
    guildName: guild.name,
    channelMention: `<#${channel.id}>`,
    args: options.args || '',
    targetMention: target?.id ? `<@${target.id}>` : null,
  };

  const payload = buildPayload(command, context);

  if (source.editReply) {
    await source.editReply(payload);
  } else if (source.reply) {
    await source.reply(payload);
  } else {
    await channel.send(payload);
  }

  command.uses += 1;
  await command.save().catch(() => {});
  return true;
}

async function runSlashCustomCommand(interaction) {
  const name = normalizeName(interaction.options.getString('name'));
  const args = interaction.options.getString('args') || '';
  const target = interaction.options.getUser('target') || interaction.user;

  const command = await CustomCommand.findOne({ guildId: interaction.guildId, name });
  if (!command || !['slash', 'both'].includes(command.triggerMode)) {
    await interaction.editReply(`No slash custom command found named **${name}**.`);
    return;
  }

  await runCustomCommand(command, interaction, { args, target });
}

async function runPrefixCustomCommand(message) {
  const candidates = await CustomCommand.find({ guildId: message.guild.id, enabled: true, triggerMode: { $in: ['prefix', 'both'] } });
  for (const command of candidates) {
    const prefix = command.prefix || '!';
    const trigger = `${prefix}${command.name}`.toLowerCase();
    const content = message.content.trim();
    if (!content.toLowerCase().startsWith(trigger)) continue;

    const nextChar = content.charAt(trigger.length);
    if (nextChar && !/\s/.test(nextChar)) continue;

    const args = content.slice(trigger.length).trim();
    await runCustomCommand(command, message, { args });
    return true;
  }
  return false;
}

module.exports = { normalizeName, runSlashCustomCommand, runPrefixCustomCommand };
