import { NextResponse } from 'next/server';
import { connectDashboardDb } from '../../../_lib/db';
import { COMMAND_CATEGORIES, getCommandCatalog } from '../../../_lib/commandCatalog';
import GuildConfig from '../../../../../../models/GuildConfig';

function cleanName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^\//, '')
    .replace(/[^a-z0-9_-]/g, '');
}

function normalizeShortcuts(shortcuts) {
  const seen = new Set();
  const output = [];

  for (const item of shortcuts || []) {
    const command = cleanName(item.command);
    const shortcut = cleanName(item.shortcut);
    if (!command || !shortcut || command === shortcut) continue;
    const key = `${command}:${shortcut}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push({ command, shortcut });
  }

  return output.slice(0, 100);
}

export async function GET(_request, { params }) {
  await connectDashboardDb();

  const guildId = params.guildId;
  const config = await GuildConfig.findOne({ guildId }).lean();
  const controls = config?.commandControls || {};

  return NextResponse.json({
    categories: COMMAND_CATEGORIES,
    commands: getCommandCatalog(),
    disabled: controls.disabled || [],
    shortcuts: controls.shortcuts || [],
    note: 'Changes sync to Discord slash commands within about 60 seconds while the bot is online.',
  });
}

export async function PUT(request, { params }) {
  await connectDashboardDb();

  const guildId = params.guildId;
  const body = await request.json();
  const disabled = [...new Set((body.disabled || []).map(cleanName).filter(Boolean))].slice(0, 200);
  const shortcuts = normalizeShortcuts(body.shortcuts);

  const config = await GuildConfig.findOneAndUpdate(
    { guildId },
    {
      $set: {
        guildId,
        'commandControls.disabled': disabled,
        'commandControls.shortcuts': shortcuts,
      },
    },
    { upsert: true, new: true },
  ).lean();

  return NextResponse.json({
    ok: true,
    disabled: config.commandControls?.disabled || [],
    shortcuts: config.commandControls?.shortcuts || [],
  });
}
