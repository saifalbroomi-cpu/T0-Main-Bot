const mongoose = require('mongoose');

const imageCardSchema = {
  enabled: { type: Boolean, default: false },
  backgroundUrl: { type: String, default: null },
  title: { type: String, default: null },
  subtitle: { type: String, default: null },
  accentColor: { type: String, default: '#5865F2' },
  textColor: { type: String, default: '#FFFFFF' },
  showAvatar: { type: Boolean, default: true },
  showMemberCount: { type: Boolean, default: true },
};

const guildConfigSchema = new mongoose.Schema({
  guildId: { type: String, required: true, unique: true },
  welcome: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    message: { type: String, default: 'Welcome to the server, {user}! 🎉' },
    dmMessage: { type: String, default: 'Welcome to **{server}**! We are glad to have you here!' },
    embedColor: { type: String, default: '#5865F2' },
    showMemberCount: { type: Boolean, default: true },
    image: imageCardSchema,
  },
  leave: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    message: { type: String, default: 'Goodbye {username}! We will miss you.' },
    image: imageCardSchema,
  },
  autoRole: {
    enabled: { type: Boolean, default: false },
    roleId: { type: String, default: null },
  },
  logs: {
    enabled: { type: Boolean, default: false },
    channels: {
      messages: { type: String, default: null },
      members: { type: String, default: null },
      voice: { type: String, default: null },
      roles: { type: String, default: null },
      channels: { type: String, default: null },
      mod: { type: String, default: null },
      transcripts: { type: String, default: null },
    },
    events: {
      messageDelete: { type: Boolean, default: true },
      messageEdit: { type: Boolean, default: true },
      memberJoin: { type: Boolean, default: true },
      memberLeave: { type: Boolean, default: true },
      roleUpdate: { type: Boolean, default: true },
      channelUpdate: { type: Boolean, default: true },
      voiceJoin: { type: Boolean, default: true },
      voiceLeave: { type: Boolean, default: true },
      voiceMove: { type: Boolean, default: true },
    },
  },
  serverStats: {
    enabled: { type: Boolean, default: false },
    updateIntervalMinutes: { type: Number, default: 10 },
    channels: [{
      enabled: { type: Boolean, default: true },
      channelId: { type: String, required: true },
      type: { type: String, required: true, enum: ['members', 'humans', 'bots', 'channels', 'roles', 'boosts', 'tickets_open', 'tickets_total'] },
      format: { type: String, default: '{label}: {count}' },
      label: { type: String, default: 'Stats' },
    }],
  },
  inviteTracking: {
    enabled: { type: Boolean, default: true },
    logChannelId: { type: String, default: null },
    fakeAccountDays: { type: Number, default: 7 },
  },
  botStatusLog: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
  },
  botPresence: {
    enabled: { type: Boolean, default: true },
    status: { type: String, default: 'online', enum: ['online', 'idle', 'dnd', 'invisible'] },
    activityType: { type: String, default: 'Watching', enum: ['Playing', 'Watching', 'Listening', 'Competing'] },
    text: { type: String, default: 'your server 👀' },
  },
  botPresenceProfiles: {
    main: {
      enabled: { type: Boolean, default: true },
      status: { type: String, default: 'online', enum: ['online', 'idle', 'dnd', 'invisible'] },
      activityType: { type: String, default: 'Watching', enum: ['Playing', 'Watching', 'Listening', 'Competing'] },
      text: { type: String, default: 'your server' },
    },
    admin: {
      enabled: { type: Boolean, default: true },
      status: { type: String, default: 'online', enum: ['online', 'idle', 'dnd', 'invisible'] },
      activityType: { type: String, default: 'Watching', enum: ['Playing', 'Watching', 'Listening', 'Competing'] },
      text: { type: String, default: 'admin tools' },
    },
  },
  stockMarketPanel: {
    enabled: { type: Boolean, default: false },
    channelId: { type: String, default: null },
    messageId: { type: String, default: null },
    recentMessageId: { type: String, default: null },
  },
  stockMarketLogs: {
    historyChannelId: { type: String, default: null },
    newsChannelId: { type: String, default: null },
    tradeLogChannelId: { type: String, default: null },
    newsEnabled: { type: Boolean, default: true },
  },
  xpSettings: {
    enabled: { type: Boolean, default: true },
    minXp: { type: Number, default: 15 },
    maxXp: { type: Number, default: 25 },
    cooldownSeconds: { type: Number, default: 60 },
    levelUpChannelId: { type: String, default: null },
    announceLevelUps: { type: Boolean, default: true },
  },
  economySettings: {
    dailyMin: { type: Number, default: 500 },
    dailyMax: { type: Number, default: 999 },
    dailyCooldownHours: { type: Number, default: 24 },
  },
  games: {
    enabled: { type: Boolean, default: true },
    economyRewards: { type: Boolean, default: false },
    minReward: { type: Number, default: 25 },
    maxReward: { type: Number, default: 100 },
    allowedChannelIds: [{ type: String }],
    disabledGames: [{ type: String }],
  },
  commandControls: {
    disabled: [{ type: String }],
    shortcuts: [{
      command: { type: String, required: true },
      shortcut: { type: String, required: true },
    }],
  },
  autoResponders: {
    enabled: { type: Boolean, default: false },
    responses: [{
      enabled: { type: Boolean, default: true },
      trigger: { type: String, required: true },
      response: { type: String, required: true },
      matchMode: { type: String, default: 'contains', enum: ['contains', 'exact', 'startsWith'] },
      channelIds: [{ type: String }],
      ignoredChannelIds: [{ type: String }],
      sendAsDm: { type: Boolean, default: false },
      deleteTrigger: { type: Boolean, default: false },
    }],
  },
  automod: {
    enabled: { type: Boolean, default: false },
    antiSpam: {
      enabled: { type: Boolean, default: false },
      maxMessages: { type: Number, default: 5 },
      interval: { type: Number, default: 5 },
    },
    antiInvite: { type: Boolean, default: false },
    antiLink: { type: Boolean, default: false },
    antiMassMention: {
      enabled: { type: Boolean, default: false },
      maxMentions: { type: Number, default: 5 },
    },
    badWords: {
      enabled: { type: Boolean, default: false },
      words: [{ type: String }],
    },
    punishment: {
      type: { type: String, default: 'warn', enum: ['warn', 'timeout', 'kick', 'ban'] },
      duration: { type: Number, default: 300000 },
      warnThreshold: { type: Number, default: 3 },
    },
    ignoredRoles: [{ type: String }],
    ignoredChannels: [{ type: String }],
  },
  tickets: {
    enabled: { type: Boolean, default: false },
    categoryId: { type: String, default: null },
    color: { type: String, default: '#5865F2' },
    title: { type: String, default: '🎫 Support Tickets' },
    description: { type: String, default: 'Need help? Open a ticket by selecting a category below!' },
    staffRoleId: { type: String, default: null },
    logChannelId: { type: String, default: null },
    transcriptChannelId: { type: String, default: null },
    panelChannelId: { type: String, default: null },
    categories: [{
      id: String,
      label: String,
      emoji: String,
      description: String,
    }],
    tempVoice: {
      enabled: { type: Boolean, default: false },
      joinChannelId: { type: String, default: null },
      categoryId: { type: String, default: null },
    },
  },
}, { timestamps: true });

module.exports = mongoose.model('GuildConfig', guildConfigSchema);
