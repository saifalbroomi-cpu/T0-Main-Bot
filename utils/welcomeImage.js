const { AttachmentBuilder } = require('discord.js');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

GlobalFonts.registerFromPath('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'DejaVu Sans');

const WIDTH = 1000;
const HEIGHT = 360;

function hexToColor(value, fallback) {
  const hex = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex : fallback;
}

function fillTemplate(text, member, mode) {
  return String(text || '')
    .replaceAll('{user}', member.user.username)
    .replaceAll('{username}', member.user.username)
    .replaceAll('{tag}', member.user.tag)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', String(member.guild.memberCount))
    .replaceAll('{mode}', mode);
}

function drawRoundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawCenteredText(ctx, text, y, maxWidth, fontSize, color, weight = '700') {
  let size = fontSize;
  ctx.fillStyle = color;
  do {
    ctx.font = `${weight} ${size}px "DejaVu Sans", Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth || size <= 24) break;
    size -= 2;
  } while (size > 24);
  ctx.fillText(text, WIDTH / 2, y);
}

async function drawBackground(ctx, imageConfig) {
  const fallbackGradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  fallbackGradient.addColorStop(0, '#111827');
  fallbackGradient.addColorStop(0.48, '#1f2937');
  fallbackGradient.addColorStop(1, hexToColor(imageConfig.accentColor, '#5865F2'));

  if (!imageConfig.backgroundUrl) {
    ctx.fillStyle = fallbackGradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    return;
  }

  try {
    const background = await loadImage(imageConfig.backgroundUrl);
    const scale = Math.max(WIDTH / background.width, HEIGHT / background.height);
    const scaledWidth = background.width * scale;
    const scaledHeight = background.height * scale;
    ctx.drawImage(background, (WIDTH - scaledWidth) / 2, (HEIGHT - scaledHeight) / 2, scaledWidth, scaledHeight);
  } catch (error) {
    ctx.fillStyle = fallbackGradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

async function createWelcomeImage(member, config, mode = 'welcome') {
  const imageConfig = config || {};
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const accentColor = hexToColor(imageConfig.accentColor, mode === 'leave' ? '#EF4444' : '#5865F2');
  const textColor = hexToColor(imageConfig.textColor, '#FFFFFF');

  await drawBackground(ctx, { ...imageConfig, accentColor });

  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, HEIGHT - 12, WIDTH, 12);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = 'rgba(17, 24, 39, 0.72)';
  drawRoundRect(ctx, 60, 46, WIDTH - 120, HEIGHT - 92, 28);
  ctx.fill();
  ctx.restore();

  if (imageConfig.showAvatar !== false) {
    const avatar = await loadImage(member.user.displayAvatarURL({ extension: 'png', size: 256 }));
    const avatarSize = 128;
    const avatarX = WIDTH / 2 - avatarSize / 2;
    const avatarY = 70;

    ctx.save();
    ctx.beginPath();
    ctx.arc(WIDTH / 2, avatarY + avatarSize / 2, avatarSize / 2 + 7, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(WIDTH / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, avatarX, avatarY, avatarSize, avatarSize);
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = fillTemplate(imageConfig.title || (mode === 'leave' ? 'Goodbye, {username}' : 'Welcome, {username}'), member, mode);
  const subtitle = fillTemplate(imageConfig.subtitle || (mode === 'leave' ? 'Thanks for being part of {server}' : 'You are member #{count} in {server}'), member, mode);

  drawCenteredText(ctx, title, 235, WIDTH - 180, 52, textColor);
  ctx.globalAlpha = 0.9;
  drawCenteredText(ctx, subtitle, 292, WIDTH - 220, 28, '#E5E7EB', '500');
  ctx.globalAlpha = 1;

  const buffer = await canvas.encode('png');
  return new AttachmentBuilder(buffer, { name: `${mode}-${member.id}.png` });
}

module.exports = { createWelcomeImage, fillTemplate };
