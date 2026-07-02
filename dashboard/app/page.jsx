'use client';

import { useEffect, useState } from 'react';
import { signIn, signOut, useSession } from 'next-auth/react';

export default function HomePage() {
  const { data: session, status } = useSession();
  const [guilds, setGuilds] = useState([]);
  const [loadingGuilds, setLoadingGuilds] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status !== 'authenticated') return;

    async function loadGuilds() {
      setLoadingGuilds(true);
      setError('');

      try {
        const response = await fetch('/api/guilds', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok || data.ok === false) {
          throw new Error(data.error || 'Could not load servers.');
        }
        setGuilds(data.guilds || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingGuilds(false);
      }
    }

    loadGuilds();
  }, [status]);

  return (
    <main className="min-h-screen bg-[#1f2227] px-6 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#5865F2] text-lg font-black">T-0</div>
            <div>
              <h1 className="text-2xl font-black">T-0 Dashboard</h1>
              <p className="text-sm text-slate-300">Select a server to manage</p>
            </div>
          </div>

          {session?.user ? (
            <div className="flex items-center gap-3">
              {session.user.image ? (
                <img src={session.user.image} alt="" className="h-9 w-9 rounded-full" />
              ) : null}
              <span className="text-sm font-bold">{session.user.name}</span>
              <button onClick={() => signOut()} className="rounded-md border border-white/10 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-white/5">Sign out</button>
            </div>
          ) : null}
        </header>

        <section className="mt-28 flex justify-center">
          {status === 'loading' ? (
            <div className="text-center text-slate-300">Loading dashboard...</div>
          ) : status !== 'authenticated' ? (
            <div className="w-full max-w-md rounded-md border border-white/10 bg-[#202431] p-8 text-center">
              <div className="text-4xl">🔐</div>
              <h2 className="mt-4 text-xl font-black">Sign in required</h2>
              <p className="mt-2 text-sm text-slate-300">Sign in with Discord to manage servers where you have Administrator permission.</p>
              <button onClick={() => signIn('discord')} className="mt-6 rounded-md bg-[#5865F2] px-5 py-3 text-sm font-black hover:bg-[#4752C4]">Sign in with Discord</button>
            </div>
          ) : loadingGuilds ? (
            <div className="text-center text-slate-300">Loading your servers...</div>
          ) : guilds.length ? (
            <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {guilds.map(guild => (
                <a key={guild.id} href={`/dashboard/${guild.id}`} className="rounded-md border border-white/10 bg-[#202431] p-5 transition hover:border-[#5865F2] hover:bg-[#252a38]">
                  <div className="flex items-center gap-4">
                    {guild.icon ? (
                      <img src={guild.icon} alt="" className="h-14 w-14 rounded-md" />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-md bg-[#151922] text-xl font-black">{guild.name.slice(0, 1)}</div>
                    )}
                    <div>
                      <h2 className="font-black">{guild.name}</h2>
                      <p className="mt-1 text-xs text-slate-400">
                        MAIN {guild.hasMainBot ? 'online' : 'missing'} • Admin {guild.hasAdminBot ? 'online' : 'not detected'}
                      </p>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="w-full max-w-lg text-center">
              <div className="text-5xl">😥</div>
              <h2 className="mt-5 text-xl font-black">No servers found</h2>
              <p className="mt-3 text-sm text-slate-300">
                You need Administrator permission in a server with T-0 MAIN or T-0 Admin.
              </p>
              {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
