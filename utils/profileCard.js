const Jimp = require('jimp');

const WIDTH = 1000;
const HEIGHT = 560;

const THEMES = {
  overview: { accent: 0x5865f2ff, accentText: 'Overview' },
  economy: { accent: 0x22c55eff, accentText: 'Economy' },
  stocks: { accent: 0xfacc15ff, accentText: 'Stocks' },
  achievements: { accent: 0xf59e0bff, accentText: 'Achievements' },
  businesses: { accent: 0x10b981ff, accentText: 'Businesses' },
};

let fontsPromise;

function loadFonts() {
  if (!fontsPromise) {
    fontsPromise = Promise.all([
      Jimp.loadFont(Jimp.FONT_SANS_16_WHITE),
      Jimp.loadFont(Jimp.FONT_SANS_32_WHITE),
      Jimp.loadFont(Jimp.FONT_SANS_64_WHITE),
      Jimp.loadFont(Jimp.FONT_SANS_16_BLACK),
      Jimp.loadFont(Jimp.FONT_SANS_32_BLACK),
    ]).then(([white16, white32, white64, black16, black32]) => ({
      white16,
      white32,
      white64,
      black16,
      black32,
    }));
  }

  return fontsPromise;
}

function formatNumber(value) {
  return Math.floor(value || 0).toLocaleString();
}

function formatCompact(value) {
  const number = Math.floor(value || 0);
  if (Math.abs(number) >= 1000000000) return `${(number / 1000000000).toFixed(1)}B`;
  if (Math.abs(number) >= 1000000) return `${(number / 1000000).toFixed(1)}M`;
  if (Math.abs(number) >= 1000) return `${(number / 1000).toFixed(1)}K`;
  return number.toLocaleString();
}

function getXpForLevel(level) {
  return level * 100 + 100;
}

function colorToRgba(color) {
  return {
    r: (color >>> 24) & 255,
    g: (color >>> 16) & 255,
    b: (color >>> 8) & 255,
    a: color & 255,
  };
}

function blendColor(base, overlay, alpha) {
  const b = colorToRgba(base);
  const o = colorToRgba(overlay);
  return Jimp.rgbaToInt(
    Math.round(b.r * (1 - alpha) + o.r * alpha),
    Math.round(b.g * (1 - alpha) + o.g * alpha),
    Math.round(b.b * (1 - alpha) + o.b * alpha),
    255,
  );
}

function clampBox(image, x, y, width, height) {
  const startX = Math.max(0, Math.floor(x));
  const startY = Math.max(0, Math.floor(y));
  const endX = Math.min(image.bitmap.width, Math.ceil(x + width));
  const endY = Math.min(image.bitmap.height, Math.ceil(y + height));

  return {
    x: startX,
    y: startY,
    width: Math.max(0, endX - startX),
    height: Math.max(0, endY - startY),
  };
}

function fillRect(image, x, y, width, height, color) {
  const box = clampBox(image, x, y, width, height);
  if (!box.width || !box.height) return;

  image.scan(box.x, box.y, box.width, box.height, function paint(px, py, idx) {
    this.bitmap.data.writeUInt32BE(color, idx);
  });
}

function fillCircle(image, cx, cy, radius, color) {
  const box = clampBox(image, cx - radius, cy - radius, radius * 2, radius * 2);
  if (!box.width || !box.height) return;

  image.scan(box.x, box.y, box.width, box.height, function paint(x, y, idx) {
    const dx = x - cx;
    const dy = y - cy;
    if ((dx * dx) + (dy * dy) <= radius * radius) {
      this.bitmap.data.writeUInt32BE(color, idx);
    }
  });
}

function truncateText(value, maxLength) {
  const text = String(value ?? '');
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 3))}...`;
}

function printText(image, font, value, x, y, maxWidth, maxLength = null) {
  image.print(font, x, y, truncateText(value, maxLength || 999), maxWidth);
}

function drawStat(image, fonts, x, y, width, label, value, accent) {
  fillRect(image, x, y, width, 88, 0x111827ff);
  fillRect(image, x, y, width, 3, accent);
  printText(image, fonts.white16, label, x + 16, y + 13, width - 32, 16);
  printText(image, fonts.white32, value, x + 16, y + 42, width - 32, 13);
}

function drawProgress(image, x, y, width, height, percent, accent) {
  const safePercent = Math.max(0, Math.min(100, percent || 0));
  fillRect(image, x, y, width, height, 0x1e293bff);
  fillRect(image, x, y, Math.max(height, Math.round((width * safePercent) / 100)), height, accent);
}

async function drawAvatar(image, avatarUrl, x, y, size, accent) {
  fillCircle(image, x + size / 2, y + size / 2, size / 2 + 7, accent);
  fillCircle(image, x + size / 2, y + size / 2, size / 2 + 2, 0x0f172aff);

  if (!avatarUrl) return;

  try {
    const avatar = await Jimp.read(avatarUrl);
    avatar.resize(size, size);

    const mask = new Jimp(size, size, 0x00000000);
    fillCircle(mask, size / 2, size / 2, size / 2, 0xffffffff);
    avatar.mask(mask, 0, 0);
    image.composite(avatar, x, y);
  } catch {
    // Leave the framed placeholder if Discord avatar loading fails.
  }
}

function drawListPanel(image, fonts, title, items, emptyText) {
  printText(image, fonts.white32, title, 74, 337, 850, 34);
  fillRect(image, 68, 370, 874, 130, 0x111827ff);
  fillRect(image, 68, 370, 874, 3, 0x334155ff);

  const rows = (items?.length ? items : [emptyText]).slice(0, 4);
  rows.forEach((row, index) => {
    printText(image, fonts.white16, row, 94, 410 + (index * 28), 820, 85);
  });
}

async function baseCard(data, themeKey, drawBody) {
  const fonts = await loadFonts();
  const theme = THEMES[themeKey] || THEMES.overview;
  const card = new Jimp(WIDTH, HEIGHT, 0x0b1020ff);

  for (let y = 0; y < HEIGHT; y += 1) {
    const alpha = y / HEIGHT;
    const color = blendColor(0x111827ff, 0x182033ff, alpha);
    fillRect(card, 0, y, WIDTH, 1, color);
  }

  fillCircle(card, 880, 55, 170, blendColor(0x0b1020ff, theme.accent, 0.20));
  fillCircle(card, 110, 535, 185, blendColor(0x0b1020ff, 0x22d3eeff, 0.16));

  fillRect(card, 34, 34, 932, 492, 0x070d1aff);
  fillRect(card, 34, 34, 932, 10, theme.accent);

  await drawAvatar(card, data.avatarUrl, 70, 70, 118, theme.accent);
  printText(card, fonts.white64, data.username, 215, 84, 470, 18);
  printText(card, fonts.white16, data.guildName || theme.accentText, 218, 155, 470, 32);

  fillRect(card, 750, 78, 170, 50, 0x111827ff);
  fillRect(card, 750, 78, 170, 3, theme.accent);
  printText(card, fonts.white16, theme.accentText, 775, 95, 130, 20);

  drawBody(card, fonts, theme);

  printText(card, fonts.white16, `Generated by T-0 - ${new Date().toLocaleDateString()}`, 72, 516, 500, 60);
  return card.getBufferAsync(Jimp.MIME_PNG);
}

function renderOverviewCard(data) {
  return baseCard(data, 'overview', (image, fonts, theme) => {
    const nextLevelXp = getXpForLevel(data.level || 0);
    const xpPercent = nextLevelXp ? Math.floor(((data.xp || 0) / nextLevelXp) * 100) : 0;

    drawStat(image, fonts, 68, 200, 205, 'Level', `${data.level || 0}`, 0xfacc15ff);
    drawStat(image, fonts, 291, 200, 205, 'Wallet', `${formatCompact(data.wallet)} coins`, 0x22c55eff);
    drawStat(image, fonts, 514, 200, 205, 'Net Worth', `${formatCompact(data.netWorth)} coins`, 0x38bdf8ff);
    drawStat(image, fonts, 737, 200, 205, 'Achievements', `${formatNumber(data.achievements)}`, 0xf59e0bff);

    printText(image, fonts.white32, 'XP Progress', 74, 333, 400, 40);
    printText(image, fonts.white16, `${formatCompact(data.xp)} / ${formatCompact(nextLevelXp)} XP`, 760, 340, 180, 24);
    drawProgress(image, 74, 365, 854, 32, xpPercent, theme.accent);

    drawStat(image, fonts, 74, 430, 260, 'Stocks', `${formatNumber(data.stockCount)} holdings`, 0xfacc15ff);
    drawStat(image, fonts, 370, 430, 260, 'Businesses', `${formatNumber(data.businessCount)} owned`, 0x22c55eff);
    drawStat(image, fonts, 666, 430, 260, 'Bank', `${formatCompact(data.bank)} coins`, 0x38bdf8ff);
  });
}

function renderEconomyCard(data) {
  return baseCard(data, 'economy', (image, fonts) => {
    drawStat(image, fonts, 68, 200, 205, 'Wallet', `${formatCompact(data.wallet)} coins`, 0x22c55eff);
    drawStat(image, fonts, 291, 200, 205, 'Bank', `${formatCompact(data.bank)} coins`, 0x38bdf8ff);
    drawStat(image, fonts, 514, 200, 205, 'Net Worth', `${formatCompact(data.netWorth)} coins`, 0xfacc15ff);
    drawStat(image, fonts, 737, 200, 205, 'Job', data.job || 'None', 0xffffffff);
    drawListPanel(image, fonts, 'Inventory', data.inventory, 'No inventory items yet');
  });
}

function renderStocksCard(data) {
  return baseCard(data, 'stocks', (image, fonts) => {
    drawStat(image, fonts, 68, 200, 205, 'Holdings', `${formatNumber(data.holdingCount)}`, 0xfacc15ff);
    drawStat(image, fonts, 291, 200, 205, 'Shares', `${formatCompact(data.totalShares)}`, 0xffffffff);
    drawStat(image, fonts, 514, 200, 205, 'Value', `${formatCompact(data.stockValue)} coins`, 0x22c55eff);
    drawStat(image, fonts, 737, 200, 205, 'P/L', data.profitText || '0 coins', 0x38bdf8ff);
    drawListPanel(image, fonts, 'Top Holdings', data.holdings, 'No stock holdings yet');
  });
}

function renderAchievementsCard(data) {
  return baseCard(data, 'achievements', (image, fonts) => {
    drawStat(image, fonts, 68, 200, 205, 'Unlocked', `${formatNumber(data.count)}`, 0xf59e0bff);
    drawStat(image, fonts, 291, 200, 205, 'Chat', `${formatCompact(data.messages)} msgs`, 0x38bdf8ff);
    drawStat(image, fonts, 514, 200, 205, 'Voice', `${formatCompact(data.voiceMinutes)} min`, 0xa78bfaff);
    drawStat(image, fonts, 737, 200, 205, 'Tickets', `${formatNumber(data.ticketsHelped)}`, 0x22c55eff);
    drawListPanel(image, fonts, 'Recent Achievement Roles', data.achievements, 'No achievements unlocked yet');
  });
}

function renderBusinessesCard(data) {
  return baseCard(data, 'businesses', (image, fonts) => {
    drawStat(image, fonts, 68, 200, 205, 'Owned', `${formatNumber(data.count)}`, 0x22c55eff);
    drawStat(image, fonts, 291, 200, 205, 'Levels', `${formatNumber(data.totalLevels)}`, 0xffffffff);
    drawStat(image, fonts, 514, 200, 205, 'Income', `${formatCompact(data.hourlyIncome)} coins`, 0xfacc15ff);
    drawStat(image, fonts, 737, 200, 205, 'Storage', `${formatNumber(data.storageHours)} hrs`, 0xfb7185ff);
    drawListPanel(image, fonts, 'Businesses', data.businesses, 'No businesses owned yet');
  });
}

module.exports = {
  renderOverviewCard,
  renderEconomyCard,
  renderStocksCard,
  renderAchievementsCard,
  renderBusinessesCard,
};
