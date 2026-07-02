const { EmbedBuilder } = require('discord.js');
const GuildConfig = require('../models/GuildConfig');
const InviteStats = require('../models/InviteStats');
const InviteJoin = require('../models/InviteJoin');

const inviteCache = new Map();

function getGuildCache(guildId) {
  if (!inviteCache.has(guildId)) inviteCache.set(guildId, new Map());
  return inviteCache.get(guildId);
}

async function cacheGuildInvites(guild) {
  const cache = getGuildCache(guild.id);
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return false;

  cache.clear();
  invites.each(invite => cache.set(invite.code, invite.uses || 0));
  return true;
}

async function findUsedInvite(guild) {
  const before = getGuildCache(guild.id);
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return null;

  let usedInvite = null;
  invites.each(invite => {
    const previousUses = before.get(invite.code) || 0;
    const currentUses = invite.uses || 0;
    if (currentUses > previousUses) usedInvite = invite;
  });

  before.clear();
  invites.each(invite => before.set(invite.code, invite.uses || 0));
  return usedInvite;
}

async function getSettings(guildId) {
  const config = await GuildConfig.findOne({ guildId }).catch(() => null);
  return config?.inviteTracking || { enabled: true, logChannelId: null, fakeAccountDays: 7 };
}

function isFakeAccount(member, fakeAccountDays) {
  const accountAge = Date.now() - member.user.createdTimestamp;
  return accountAge < Math.max(0, Number(fakeAccountDays) || 0) * 24 * 60 * 60 * 1000;
}

async function sendInviteLog(guild, settings, title, color, fields) {
  if (!settings?.logChannelId) return;
  const channel = guild.channels.cache.get(settings.logChannelId) || await guild.channels.fetch(settings.logChannelId).catch(() => null);
  if (!channel) return;

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .addFields(fields)
    .setTimestamp();

  await channel.send({ embeds: [embed] }).catch(() => {});
}

async function handleMemberJoin(member) {
  const settings = await getSettings(member.guild.id);
  if (settings.enabled === false) return;

  const usedInvite = await findUsedInvite(member.guild);
  const inviter = usedInvite?.inviter || null;
  const fake = isFakeAccount(member, settings.fakeAccountDays ?? 7);

  await InviteJoin.create({
    guildId: member.guild.id,
    userId: member.id,
    inviterId: inviter?.id || null,
    inviteCode: usedInvite?.code || null,
    joinedAt: new Date(),
    fake,
  }).catch(() => {});

  if (inviter && inviter.id !== member.id) {
    await InviteStats.findOneAndUpdate(
      { guildId: member.guild.id, userId: inviter.id },
      {
        $inc: { total: 1, [fake ? 'fake' : 'real']: 1 },
        $push: { invitedUsers: { userId: member.id, inviteCode: usedInvite.code, joinedAt: new Date(), fake } },
      },
      { upsert: true, new: true }
    );
  }

  await sendInviteLog(member.guild, settings, 'Invite Used', 0x2ecc71, [
    { name: 'Member', value: `${member.user.tag} (${member.id})`, inline: false },
    { name: 'Inviter', value: inviter ? `${inviter.tag} (${inviter.id})` : 'Unknown invite', inline: true },
    { name: 'Code', value: usedInvite?.code || 'Unknown', inline: true },
    { name: 'Account Age', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
    { name: 'Marked Fake', value: fake ? 'Yes' : 'No', inline: true },
  ]);
}

async function handleMemberLeave(member) {
  const settings = await getSettings(member.guild.id);
  if (settings.enabled === false) return;

  const join = await InviteJoin.findOne({ guildId: member.guild.id, userId: member.id, leftAt: null }).sort({ joinedAt: -1 });
  if (!join) return;

  join.leftAt = new Date();
  await join.save();

  if (join.inviterId) {
    await InviteStats.findOneAndUpdate(
      { guildId: member.guild.id, userId: join.inviterId },
      {
        $inc: { left: 1 },
        $set: { 'invitedUsers.$[item].leftAt': new Date() },
      },
      { arrayFilters: [{ 'item.userId': member.id, 'item.leftAt': null }] }
    ).catch(() => {});
  }

  await sendInviteLog(member.guild, settings, 'Invited Member Left', 0xe67e22, [
    { name: 'Member', value: `${member.user.tag} (${member.id})`, inline: false },
    { name: 'Inviter', value: join.inviterId ? `<@${join.inviterId}>` : 'Unknown invite', inline: true },
    { name: 'Code', value: join.inviteCode || 'Unknown', inline: true },
    { name: 'Stayed For', value: join.joinedAt ? `<t:${Math.floor(join.joinedAt.getTime() / 1000)}:R>` : 'Unknown', inline: true },
  ]);
}

async function startInviteTracker(client) {
  for (const guild of client.guilds.cache.values()) {
    await cacheGuildInvites(guild);
  }
  console.log('Invite tracker cache started.');
}

module.exports = { startInviteTracker, cacheGuildInvites, handleMemberJoin, handleMemberLeave };
