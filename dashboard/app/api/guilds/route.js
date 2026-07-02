import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route';

const DISCORD_API = 'https://discord.com/api/v10';
const ADMINISTRATOR = 0x8n;

function hasAdministrator(permissions) {
  try {
    return (BigInt(permissions || 0) & ADMINISTRATOR) === ADMINISTRATOR;
  } catch {
    return false;
  }
}

async function fetchDiscordJson(url, headers) {
  const response = await fetch(url, {
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    return null;
  }

  return response.json();
}

async function fetchUserGuilds(accessToken) {
  if (!accessToken) return [];
  const data = await fetchDiscordJson(`${DISCORD_API}/users/@me/guilds`, {
    Authorization: `Bearer ${accessToken}`,
  });
  return Array.isArray(data) ? data : [];
}

async function fetchBotGuildIds(token) {
  if (!token) return new Set();
  const data = await fetchDiscordJson(`${DISCORD_API}/users/@me/guilds`, {
    Authorization: `Bot ${token}`,
  });
  if (!Array.isArray(data)) return new Set();
  return new Set(data.map(guild => guild.id));
}

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.accessToken) {
    return NextResponse.json({ ok: false, error: 'Not signed in.' }, { status: 401 });
  }

  const userGuilds = await fetchUserGuilds(session.accessToken);
  const adminGuilds = userGuilds.filter(guild => hasAdministrator(guild.permissions));

  const mainGuildIds = await fetchBotGuildIds(process.env.T0_MAIN_TOKEN || process.env.BOT_TOKEN);
  const adminBotGuildIds = await fetchBotGuildIds(process.env.T0_ADMIN_TOKEN || process.env.ADMIN_BOT_TOKEN);
  const knownGuildIds = new Set([
    ...mainGuildIds,
    ...adminBotGuildIds,
    ...(process.env.GUILD_ID ? [process.env.GUILD_ID] : []),
  ]);

  const guilds = adminGuilds
    .filter(guild => knownGuildIds.size === 0 || knownGuildIds.has(guild.id))
    .map(guild => ({
      id: guild.id,
      name: guild.name,
      icon: guild.icon
        ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`
        : null,
      hasMainBot: mainGuildIds.has(guild.id) || guild.id === process.env.GUILD_ID,
      hasAdminBot: adminBotGuildIds.has(guild.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({ ok: true, guilds });
}
