import { NextResponse } from 'next/server';
import { connectDashboardDb } from '../../../_lib/db';
import GuildConfig from '../../../../../../models/GuildConfig';

const MATCH_MODES = new Set(['contains', 'exact', 'startsWith']);

function cleanId(value) {
  return String(value || '').trim().replace(/[^0-9]/g, '');
}

function cleanList(value) {
  if (Array.isArray(value)) return value.map(cleanId).filter(Boolean);
  return String(value || '')
    .split(/[\s,]+/)
    .map(cleanId)
    .filter(Boolean);
}

function normalizeResponder(item) {
  const trigger = String(item.trigger || '').trim().slice(0, 120);
  const response = String(item.response || '').trim().slice(0, 2000);
  if (!trigger || !response) return null;

  const matchMode = MATCH_MODES.has(item.matchMode) ? item.matchMode : 'contains';

  return {
    enabled: item.enabled !== false,
    trigger,
    response,
    matchMode,
    channelIds: cleanList(item.channelIds),
    ignoredChannelIds: cleanList(item.ignoredChannelIds),
    sendAsDm: Boolean(item.sendAsDm),
    deleteTrigger: Boolean(item.deleteTrigger),
  };
}

export async function GET(_request, { params }) {
  await connectDashboardDb();

  const config = await GuildConfig.findOne({ guildId: params.guildId }).lean();
  const autoResponders = config?.autoResponders || {};

  return NextResponse.json({
    enabled: Boolean(autoResponders.enabled),
    responses: autoResponders.responses || [],
    note: 'Auto responders work instantly after saving because message handling reads this config from MongoDB.',
  });
}

export async function PUT(request, { params }) {
  await connectDashboardDb();

  const body = await request.json();
  const responses = (body.responses || [])
    .map(normalizeResponder)
    .filter(Boolean)
    .slice(0, 50);

  const config = await GuildConfig.findOneAndUpdate(
    { guildId: params.guildId },
    {
      $set: {
        guildId: params.guildId,
        'autoResponders.enabled': Boolean(body.enabled),
        'autoResponders.responses': responses,
      },
    },
    { upsert: true, new: true },
  ).lean();

  return NextResponse.json({
    ok: true,
    enabled: Boolean(config.autoResponders?.enabled),
    responses: config.autoResponders?.responses || [],
  });
}
