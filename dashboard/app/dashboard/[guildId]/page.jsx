'use client';

import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Copy, Database, Eye, MessageSquare, Plus, Save, Search, Shield, SlidersHorizontal, Trash2, Zap } from 'lucide-react';

const emptyResponder = {
  enabled: true,
  trigger: '',
  response: '',
  matchMode: 'contains',
  channelIds: '',
  ignoredChannelIds: '',
  sendAsDm: false,
  deleteTrigger: false,
};

const emptyArkCategory = {
  name: '',
  emoji: '📚',
  description: '',
  visible: true,
  sortOrder: 0,
};

const emptyArkGuide = {
  categoryId: '',
  title: '',
  subtitle: '',
  questionText: '',
  mapName: '',
  locationName: '',
  coordinates: '',
  description: '',
  recommendedDino: '',
  recommendedTool: '',
  dangerLevel: '',
  tipsText: '',
  codeBlock: '',
  codeLanguage: '',
  imageUrl: '',
  thumbnailUrl: '',
  footerText: '',
  extraFieldsText: '',
  visible: true,
  sortOrder: 0,
};

function listToText(value) {
  if (Array.isArray(value)) return value.join(', ');
  return value || '';
}

export default function GuildDashboard({ params }) {
  const guildId = params.guildId;
  const [activeTab, setActiveTab] = useState('commands');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState([]);
  const [commands, setCommands] = useState([]);
  const [disabled, setDisabled] = useState([]);
  const [shortcuts, setShortcuts] = useState([]);
  const [respondersEnabled, setRespondersEnabled] = useState(false);
  const [responses, setResponses] = useState([]);
  const [arkSettings, setArkSettings] = useState({
    enabled: false,
    defaultVisibility: 'ephemeral',
    allowedChannelIds: '',
    allowedRoleIds: '',
    embedColor: '#5865F2',
    moduleTitle: 'T-0 ARK Database',
    moduleDescription: 'Select a category below to view ARK guides.',
  });
  const [arkCategories, setArkCategories] = useState([]);
  const [arkGuides, setArkGuides] = useState([]);
  const [selectedArkCategoryId, setSelectedArkCategoryId] = useState('');
  const [selectedArkGuideId, setSelectedArkGuideId] = useState('');
  const [arkCategoryDraft, setArkCategoryDraft] = useState(emptyArkCategory);
  const [arkGuideDraft, setArkGuideDraft] = useState(emptyArkGuide);
  const [arkSearch, setArkSearch] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [commandsRes, respondersRes, arkRes] = await Promise.all([
        fetch(`/api/guilds/${guildId}/commands`),
        fetch(`/api/guilds/${guildId}/autoresponders`),
        fetch(`/api/guilds/${guildId}/ark`),
      ]);
      const commandData = await commandsRes.json();
      const responderData = await respondersRes.json();
      const arkData = await arkRes.json();

      setCategories(commandData.categories || []);
      setCommands(commandData.commands || []);
      setDisabled(commandData.disabled || []);
      setShortcuts(commandData.shortcuts || []);
      setRespondersEnabled(Boolean(responderData.enabled));
      setResponses((responderData.responses || []).map(item => ({
        ...item,
        channelIds: listToText(item.channelIds),
        ignoredChannelIds: listToText(item.ignoredChannelIds),
      })));
      setArkSettings({
        ...(arkData.settings || {}),
        allowedChannelIds: listToText(arkData.settings?.allowedChannelIds),
        allowedRoleIds: listToText(arkData.settings?.allowedRoleIds),
      });
      setArkCategories(arkData.categories || []);
      setArkGuides((arkData.guides || []).map(guide => ({
        ...guide,
        tipsText: (guide.tips || []).join('\n'),
        extraFieldsText: (guide.extraFields || []).map(field => `${field.name}: ${field.value}`).join('\n'),
      })));
      setStatus(commandData.note || responderData.note || '');
      setLoading(false);
    }

    load().catch(err => {
      setStatus(`Failed to load dashboard: ${err.message}`);
      setLoading(false);
    });
  }, [guildId]);

  const disabledSet = useMemo(() => new Set(disabled), [disabled]);
  const shortcutMap = useMemo(() => {
    const map = new Map();
    shortcuts.forEach(item => map.set(item.command, item.shortcut));
    return map;
  }, [shortcuts]);

  const visibleCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.map(category => {
      const list = commands.filter(command => command.categoryId === category.id)
        .filter(command => !q || command.name.includes(q) || category.name.toLowerCase().includes(q));
      return { ...category, commands: list };
    }).filter(category => category.commands.length);
  }, [categories, commands, query]);

  const selectedArkGuide = useMemo(() => (
    arkGuides.find(guide => guide.guideId === selectedArkGuideId) || null
  ), [arkGuides, selectedArkGuideId]);

  const filteredArkGuides = useMemo(() => {
    const q = arkSearch.trim().toLowerCase();
    return arkGuides
      .filter(guide => !selectedArkCategoryId || guide.categoryId === selectedArkCategoryId)
      .filter(guide => !q || [guide.title, guide.questionText, guide.subtitle, guide.mapName, guide.locationName, guide.coordinates, guide.description].join(' ').toLowerCase().includes(q));
  }, [arkGuides, selectedArkCategoryId, arkSearch]);

  function textToList(value) {
    return String(value || '').split(/[\n,]+/).map(item => item.trim()).filter(Boolean);
  }

  function parseExtraFields(value) {
    return String(value || '').split('\n').map(line => {
      const [name, ...rest] = line.split(':');
      return { name: name?.trim(), value: rest.join(':').trim(), inline: true };
    }).filter(item => item.name && item.value);
  }

  function normalizeArkGuideForSave(guide) {
    return {
      ...guide,
      tips: textToList(guide.tipsText),
      extraFields: parseExtraFields(guide.extraFieldsText),
    };
  }

  function applyArkData(data) {
    if (data.settings) {
      setArkSettings({
        ...data.settings,
        allowedChannelIds: listToText(data.settings.allowedChannelIds),
        allowedRoleIds: listToText(data.settings.allowedRoleIds),
      });
    }
    setArkCategories(data.categories || []);
    setArkGuides((data.guides || []).map(guide => ({
      ...guide,
      tipsText: (guide.tips || []).join('\n'),
      extraFieldsText: (guide.extraFields || []).map(field => `${field.name}: ${field.value}`).join('\n'),
    })));
  }

  function editArkCategory(category) {
    setSelectedArkCategoryId(category.categoryId);
    setArkCategoryDraft({ ...emptyArkCategory, ...category });
    setArkGuideDraft(current => ({ ...current, categoryId: category.categoryId }));
  }

  function editArkGuide(guide) {
    setSelectedArkGuideId(guide.guideId);
    setSelectedArkCategoryId(guide.categoryId);
    setArkGuideDraft({ ...emptyArkGuide, ...guide });
  }

  function toggleCommand(name) {
    setDisabled(current => current.includes(name)
      ? current.filter(item => item !== name)
      : [...current, name]);
  }

  function setShortcut(command, shortcut) {
    const clean = shortcut.toLowerCase().replace(/^\//, '').replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    setShortcuts(current => {
      const rest = current.filter(item => item.command !== command);
      if (!clean || clean === command) return rest;
      return [...rest, { command, shortcut: clean }];
    });
  }

  function updateResponder(index, patch) {
    setResponses(current => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addResponder() {
    setResponses(current => [...current, { ...emptyResponder }]);
  }

  function removeResponder(index) {
    setResponses(current => current.filter((_, i) => i !== index));
  }

  async function saveCommands() {
    const res = await fetch(`/api/guilds/${guildId}/commands`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disabled, shortcuts }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Command save failed.');
    setDisabled(data.disabled || []);
    setShortcuts(data.shortcuts || []);
    return 'Saved. T-0 will sync Discord slash commands within about 60 seconds.';
  }

  async function saveResponders() {
    const res = await fetch(`/api/guilds/${guildId}/autoresponders`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: respondersEnabled, responses }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Auto responder save failed.');
    setRespondersEnabled(Boolean(data.enabled));
    setResponses((data.responses || []).map(item => ({
      ...item,
      channelIds: listToText(item.channelIds),
      ignoredChannelIds: listToText(item.ignoredChannelIds),
    })));
    return 'Saved. Auto responders are live now.';
  }

  async function arkRequest(method, body, queryString = '') {
    const res = await fetch(`/api/guilds/${guildId}/ark${queryString}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || 'ARK Database request failed.');
    applyArkData(data);
    return data;
  }

  async function saveArk() {
    await arkRequest('PUT', { action: 'settings', settings: arkSettings });
    return 'Saved. ARK Database settings are live now.';
  }

  async function saveArkCategory() {
    if (arkCategoryDraft.categoryId) {
      await arkRequest('PUT', { action: 'category', categoryId: arkCategoryDraft.categoryId, category: arkCategoryDraft });
    } else {
      await arkRequest('POST', { action: 'createCategory', category: arkCategoryDraft });
      setArkCategoryDraft(emptyArkCategory);
    }
    setStatus('ARK category saved.');
  }

  async function deleteArkCategory(categoryId) {
    await arkRequest('DELETE', null, `?type=category&id=${encodeURIComponent(categoryId)}`);
    if (selectedArkCategoryId === categoryId) setSelectedArkCategoryId('');
    setStatus('ARK category deleted.');
  }

  async function saveArkGuide() {
    const guide = normalizeArkGuideForSave(arkGuideDraft);
    if (arkGuideDraft.guideId) {
      await arkRequest('PUT', { action: 'guide', guideId: arkGuideDraft.guideId, guide });
    } else {
      await arkRequest('POST', { action: 'createGuide', guide });
      setArkGuideDraft({ ...emptyArkGuide, categoryId: guide.categoryId });
    }
    setStatus('ARK guide saved.');
  }

  async function deleteArkGuide(guideId) {
    await arkRequest('DELETE', null, `?type=guide&id=${encodeURIComponent(guideId)}`);
    if (selectedArkGuideId === guideId) setSelectedArkGuideId('');
    setStatus('ARK guide deleted.');
  }

  async function duplicateArkGuide(guideId) {
    await arkRequest('POST', { action: 'duplicateGuide', guideId });
    setStatus('ARK guide duplicated.');
  }

  async function seedArkCategories() {
    await arkRequest('POST', { action: 'seed' });
    setStatus('Starter ARK categories created.');
  }

  async function save() {
    setSaving(true);
    setStatus('Saving...');
    try {
      const message = activeTab === 'commands' ? await saveCommands() : activeTab === 'responders' ? await saveResponders() : await saveArk();
      setStatus(message);
    } catch (err) {
      setStatus(err.message);
    }
    setSaving(false);
  }

  return (
    <main className="min-h-screen bg-[#15171f] text-white">
      <div className="border-b border-white/10 bg-[#1f2330]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <div className="flex items-center gap-3">
              <SlidersHorizontal className="h-6 w-6 text-[#5865F2]" />
              <h1 className="text-2xl font-bold">Control Center</h1>
            </div>
            <p className="mt-1 text-sm text-slate-400">Manage commands, shortcuts, and automatic server replies.</p>
          </div>
          <button
            onClick={save}
            disabled={saving || loading}
            className="inline-flex items-center gap-2 rounded-md bg-[#5865F2] px-4 py-2 text-sm font-bold text-white hover:bg-[#4752C4] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-6">
        <div className="mb-5 flex gap-2">
          <button onClick={() => setActiveTab('commands')} className={`rounded-md px-4 py-2 text-sm font-bold ${activeTab === 'commands' ? 'bg-[#5865F2]' : 'bg-[#202431] text-slate-300 hover:bg-[#2b3040]'}`}>Commands</button>
          <button onClick={() => setActiveTab('responders')} className={`rounded-md px-4 py-2 text-sm font-bold ${activeTab === 'responders' ? 'bg-[#5865F2]' : 'bg-[#202431] text-slate-300 hover:bg-[#2b3040]'}`}>Auto Responders</button>
          <button onClick={() => setActiveTab('ark')} className={`rounded-md px-4 py-2 text-sm font-bold ${activeTab === 'ark' ? 'bg-[#5865F2]' : 'bg-[#202431] text-slate-300 hover:bg-[#2b3040]'}`}>ARK Database</button>
        </div>

        {status && (
          <div className="mb-5 rounded-md border border-[#5865F2]/40 bg-[#5865F2]/10 px-4 py-3 text-sm text-slate-200">
            {status}
          </div>
        )}

        {activeTab === 'commands' && (
          <>
            <div className="mb-6 grid gap-4 md:grid-cols-3">
              <div className="rounded-md border border-white/10 bg-[#202431] p-4"><div className="flex items-center gap-2 text-sm text-slate-400"><Zap className="h-4 w-4" /> Commands</div><div className="mt-2 text-3xl font-black">{commands.length}</div></div>
              <div className="rounded-md border border-white/10 bg-[#202431] p-4"><div className="flex items-center gap-2 text-sm text-slate-400"><Shield className="h-4 w-4" /> Disabled</div><div className="mt-2 text-3xl font-black text-red-400">{disabled.length}</div></div>
              <div className="rounded-md border border-white/10 bg-[#202431] p-4"><div className="flex items-center gap-2 text-sm text-slate-400"><SlidersHorizontal className="h-4 w-4" /> Shortcuts</div><div className="mt-2 text-3xl font-black text-emerald-400">{shortcuts.length}</div></div>
            </div>

            <div className="mb-5 flex items-center gap-3 rounded-md border border-white/10 bg-[#202431] px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search commands..." className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500" />
            </div>

            {loading ? <div className="rounded-md border border-white/10 bg-[#202431] p-8 text-slate-300">Loading commands...</div> : (
              <div className="space-y-5">
                {visibleCategories.map(category => (
                  <section key={category.id} className="rounded-md border border-white/10 bg-[#202431]">
                    <div className="border-b border-white/10 px-5 py-4"><h2 className="text-lg font-bold">{category.name}</h2></div>
                    <div className="divide-y divide-white/10">
                      {category.commands.map(command => {
                        const isDisabled = disabledSet.has(command.name);
                        return (
                          <div key={command.name} className="grid gap-4 px-5 py-4 md:grid-cols-[1fr_180px_180px] md:items-center">
                            <div><div className="font-mono text-base font-bold">/{command.name}</div><div className="mt-1 text-xs text-slate-400">{isDisabled ? 'Hidden from Discord slash commands after sync.' : 'Enabled for this server.'}</div></div>
                            <input value={shortcutMap.get(command.name) || ''} onChange={event => setShortcut(command.name, event.target.value)} placeholder="shortcut" className="rounded-md border border-white/10 bg-[#151922] px-3 py-2 font-mono text-sm outline-none focus:border-[#5865F2]" />
                            <button onClick={() => toggleCommand(command.name)} className={`rounded-md px-4 py-2 text-sm font-bold ${isDisabled ? 'bg-red-500/20 text-red-200 hover:bg-red-500/30' : 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'}`}>{isDisabled ? 'Disabled' : 'Enabled'}</button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'responders' && (
          <section className="rounded-md border border-white/10 bg-[#202431]">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div><h2 className="flex items-center gap-2 text-lg font-bold"><MessageSquare className="h-5 w-5 text-[#5865F2]" /> Auto Responders</h2><p className="mt-1 text-sm text-slate-400">Reply automatically when members type matching text.</p></div>
              <button onClick={() => setRespondersEnabled(value => !value)} className={`rounded-md px-4 py-2 text-sm font-bold ${respondersEnabled ? 'bg-emerald-500/20 text-emerald-200' : 'bg-red-500/20 text-red-200'}`}>{respondersEnabled ? 'Enabled' : 'Disabled'}</button>
            </div>

            <div className="space-y-4 p-5">
              <button onClick={addResponder} className="inline-flex items-center gap-2 rounded-md bg-[#5865F2] px-4 py-2 text-sm font-bold hover:bg-[#4752C4]"><Plus className="h-4 w-4" /> Add Response</button>

              {responses.length === 0 && <div className="rounded-md border border-white/10 bg-[#151922] p-6 text-sm text-slate-400">No auto responses yet.</div>}

              {responses.map((item, index) => (
                <div key={index} className="rounded-md border border-white/10 bg-[#151922] p-4">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="font-bold">Response #{index + 1}</div>
                    <div className="flex gap-2">
                      <button onClick={() => updateResponder(index, { enabled: !item.enabled })} className={`rounded-md px-3 py-2 text-xs font-bold ${item.enabled ? 'bg-emerald-500/20 text-emerald-200' : 'bg-red-500/20 text-red-200'}`}>{item.enabled ? 'On' : 'Off'}</button>
                      <button onClick={() => removeResponder(index)} className="rounded-md bg-red-500/20 p-2 text-red-200 hover:bg-red-500/30"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <label className="text-sm text-slate-300">Trigger<input value={item.trigger} onChange={event => updateResponder(index, { trigger: event.target.value })} placeholder="hello" className="mt-2 w-full rounded-md border border-white/10 bg-[#202431] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Match<select value={item.matchMode} onChange={event => updateResponder(index, { matchMode: event.target.value })} className="mt-2 w-full rounded-md border border-white/10 bg-[#202431] px-3 py-2 text-white outline-none focus:border-[#5865F2]"><option value="contains">Contains</option><option value="exact">Exact</option><option value="startsWith">Starts with</option></select></label>
                    <label className="text-sm text-slate-300">Allowed Channel IDs<input value={item.channelIds || ''} onChange={event => updateResponder(index, { channelIds: event.target.value })} placeholder="optional" className="mt-2 w-full rounded-md border border-white/10 bg-[#202431] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  </div>

                  <label className="mt-4 block text-sm text-slate-300">Response<textarea value={item.response} onChange={event => updateResponder(index, { response: event.target.value })} placeholder="Hi {user}, welcome to {server}!" rows={4} className="mt-2 w-full rounded-md border border-white/10 bg-[#202431] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>

                  <div className="mt-4 grid gap-4 md:grid-cols-3">
                    <label className="text-sm text-slate-300">Ignored Channel IDs<input value={item.ignoredChannelIds || ''} onChange={event => updateResponder(index, { ignoredChannelIds: event.target.value })} placeholder="optional" className="mt-2 w-full rounded-md border border-white/10 bg-[#202431] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="flex items-center gap-2 pt-8 text-sm text-slate-300"><input type="checkbox" checked={Boolean(item.sendAsDm)} onChange={event => updateResponder(index, { sendAsDm: event.target.checked })} /> Send as DM</label>
                    <label className="flex items-center gap-2 pt-8 text-sm text-slate-300"><input type="checkbox" checked={Boolean(item.deleteTrigger)} onChange={event => updateResponder(index, { deleteTrigger: event.target.checked })} /> Delete trigger message</label>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'ark' && (
          <section className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
              <div className="rounded-md border border-white/10 bg-[#202431] p-5">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold"><Database className="h-5 w-5 text-[#5865F2]" /> T-0 ARK Database</h2>
                    <p className="mt-1 text-sm text-slate-400">Dashboard controls the guide data. Discord displays it through /ark.</p>
                  </div>
                  <button onClick={() => setArkSettings(current => ({ ...current, enabled: !current.enabled }))} className={`rounded-md px-4 py-2 text-sm font-bold ${arkSettings.enabled ? 'bg-emerald-500/20 text-emerald-200' : 'bg-red-500/20 text-red-200'}`}>{arkSettings.enabled ? 'Enabled' : 'Disabled'}</button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <label className="text-sm text-slate-300">Response Visibility<select value={arkSettings.defaultVisibility || 'ephemeral'} onChange={event => setArkSettings(current => ({ ...current, defaultVisibility: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]"><option value="ephemeral">Private / Ephemeral</option><option value="public">Public</option></select></label>
                  <label className="text-sm text-slate-300">Embed Color<input value={arkSettings.embedColor || '#5865F2'} onChange={event => setArkSettings(current => ({ ...current, embedColor: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 font-mono text-white outline-none focus:border-[#5865F2]" /></label>
                  <label className="text-sm text-slate-300">Allowed Channel IDs<input value={arkSettings.allowedChannelIds || ''} onChange={event => setArkSettings(current => ({ ...current, allowedChannelIds: event.target.value }))} placeholder="blank = all channels" className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  <label className="text-sm text-slate-300">Allowed Role IDs<input value={arkSettings.allowedRoleIds || ''} onChange={event => setArkSettings(current => ({ ...current, allowedRoleIds: event.target.value }))} placeholder="blank = everyone" className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                </div>

                <label className="mt-4 block text-sm text-slate-300">Module Title<input value={arkSettings.moduleTitle || ''} onChange={event => setArkSettings(current => ({ ...current, moduleTitle: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                <label className="mt-4 block text-sm text-slate-300">Module Description<textarea value={arkSettings.moduleDescription || ''} onChange={event => setArkSettings(current => ({ ...current, moduleDescription: event.target.value }))} rows={3} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
              </div>

              <div className="rounded-md border border-white/10 bg-[#202431] p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="h-5 w-5 text-[#5865F2]" /> Categories</h2>
                  <button onClick={seedArkCategories} className="rounded-md bg-[#5865F2] px-3 py-2 text-xs font-bold hover:bg-[#4752C4]">Starter Categories</button>
                </div>

                <div className="mb-4 grid gap-3 md:grid-cols-[80px_1fr_80px]">
                  <input value={arkCategoryDraft.emoji || ''} onChange={event => setArkCategoryDraft(current => ({ ...current, emoji: event.target.value }))} placeholder="Emoji" className="rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" />
                  <input value={arkCategoryDraft.name || ''} onChange={event => setArkCategoryDraft(current => ({ ...current, name: event.target.value }))} placeholder="Category name" className="rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" />
                  <input type="number" value={arkCategoryDraft.sortOrder || 0} onChange={event => setArkCategoryDraft(current => ({ ...current, sortOrder: Number(event.target.value) }))} className="rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" />
                </div>
                <input value={arkCategoryDraft.description || ''} onChange={event => setArkCategoryDraft(current => ({ ...current, description: event.target.value }))} placeholder="Category description" className="mb-3 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" />
                <div className="mb-4 flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={arkCategoryDraft.visible !== false} onChange={event => setArkCategoryDraft(current => ({ ...current, visible: event.target.checked }))} /> Visible</label>
                  <button onClick={saveArkCategory} className="rounded-md bg-emerald-500/20 px-4 py-2 text-sm font-bold text-emerald-200 hover:bg-emerald-500/30">{arkCategoryDraft.categoryId ? 'Save Category' : 'Add Category'}</button>
                  <button onClick={() => setArkCategoryDraft(emptyArkCategory)} className="rounded-md bg-white/10 px-4 py-2 text-sm font-bold text-slate-200 hover:bg-white/15">New</button>
                </div>

                <div className="max-h-72 space-y-2 overflow-auto pr-1">
                  {arkCategories.map(category => (
                    <div key={category.categoryId} className={`flex items-center justify-between gap-3 rounded-md border border-white/10 bg-[#151922] p-3 ${selectedArkCategoryId === category.categoryId ? 'ring-1 ring-[#5865F2]' : ''}`}>
                      <button onClick={() => editArkCategory(category)} className="min-w-0 text-left">
                        <div className="truncate font-bold">{category.emoji} {category.name}</div>
                        <div className="truncate text-xs text-slate-400">{category.visible ? 'Visible' : 'Hidden'} • Sort {category.sortOrder}</div>
                      </button>
                      <button onClick={() => deleteArkCategory(category.categoryId)} className="rounded-md bg-red-500/20 p-2 text-red-200 hover:bg-red-500/30"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {!arkCategories.length && <div className="rounded-md border border-white/10 bg-[#151922] p-4 text-sm text-slate-400">No categories yet.</div>}
                </div>
              </div>
            </div>

            <div className="grid gap-5 xl:grid-cols-[1fr_1.1fr]">
              <div className="rounded-md border border-white/10 bg-[#202431] p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-lg font-bold"><Search className="h-5 w-5 text-[#5865F2]" /> Guide Entries</h2>
                  <input value={arkSearch} onChange={event => setArkSearch(event.target.value)} placeholder="Search guides..." className="w-48 rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-sm text-white outline-none focus:border-[#5865F2]" />
                </div>

                <select value={selectedArkCategoryId} onChange={event => {
                  setSelectedArkCategoryId(event.target.value);
                  setArkGuideDraft(current => ({ ...current, categoryId: event.target.value }));
                }} className="mb-4 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]">
                  <option value="">All categories</option>
                  {arkCategories.map(category => <option key={category.categoryId} value={category.categoryId}>{category.emoji} {category.name}</option>)}
                </select>

                <div className="max-h-[600px] space-y-2 overflow-auto pr-1">
                  {filteredArkGuides.map(guide => {
                    const category = arkCategories.find(item => item.categoryId === guide.categoryId);
                    return (
                      <div key={guide.guideId} className={`rounded-md border border-white/10 bg-[#151922] p-3 ${selectedArkGuideId === guide.guideId ? 'ring-1 ring-[#5865F2]' : ''}`}>
                        <div className="flex items-start justify-between gap-3">
                          <button onClick={() => editArkGuide(guide)} className="min-w-0 text-left">
                            <div className="truncate font-bold">{guide.title}</div>
                            <div className="mt-1 text-xs text-slate-400">{category?.name || 'No category'} • {guide.visible ? 'Visible' : 'Hidden'} • {guide.mapName || 'No map'} • Sort {guide.sortOrder}</div>
                          </button>
                          <div className="flex gap-2">
                            <button onClick={() => duplicateArkGuide(guide.guideId)} className="rounded-md bg-white/10 p-2 text-slate-200 hover:bg-white/15"><Copy className="h-4 w-4" /></button>
                            <button onClick={() => deleteArkGuide(guide.guideId)} className="rounded-md bg-red-500/20 p-2 text-red-200 hover:bg-red-500/30"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {!filteredArkGuides.length && <div className="rounded-md border border-white/10 bg-[#151922] p-4 text-sm text-slate-400">No matching guides yet.</div>}
                </div>
              </div>

              <div className="space-y-5">
                <div className="rounded-md border border-white/10 bg-[#202431] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-bold">{arkGuideDraft.guideId ? 'Edit Guide' : 'Add Guide'}</h2>
                    <button onClick={() => {
                      setSelectedArkGuideId('');
                      setArkGuideDraft({ ...emptyArkGuide, categoryId: selectedArkCategoryId });
                    }} className="rounded-md bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/15">New Guide</button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="text-sm text-slate-300">Category<select value={arkGuideDraft.categoryId || ''} onChange={event => setArkGuideDraft(current => ({ ...current, categoryId: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]"><option value="">Choose category</option>{arkCategories.map(category => <option key={category.categoryId} value={category.categoryId}>{category.emoji} {category.name}</option>)}</select></label>
                    <label className="text-sm text-slate-300">Sort Order<input type="number" value={arkGuideDraft.sortOrder || 0} onChange={event => setArkGuideDraft(current => ({ ...current, sortOrder: Number(event.target.value) }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  </div>
                  <label className="mt-4 block text-sm text-slate-300">Title<input value={arkGuideDraft.title || ''} onChange={event => setArkGuideDraft(current => ({ ...current, title: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="text-sm text-slate-300">Subtitle<input value={arkGuideDraft.subtitle || ''} onChange={event => setArkGuideDraft(current => ({ ...current, subtitle: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Question Text<input value={arkGuideDraft.questionText || ''} onChange={event => setArkGuideDraft(current => ({ ...current, questionText: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Map<input value={arkGuideDraft.mapName || ''} onChange={event => setArkGuideDraft(current => ({ ...current, mapName: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Location<input value={arkGuideDraft.locationName || ''} onChange={event => setArkGuideDraft(current => ({ ...current, locationName: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Coordinates<input value={arkGuideDraft.coordinates || ''} onChange={event => setArkGuideDraft(current => ({ ...current, coordinates: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Danger Level<input value={arkGuideDraft.dangerLevel || ''} onChange={event => setArkGuideDraft(current => ({ ...current, dangerLevel: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Recommended Dino<input value={arkGuideDraft.recommendedDino || ''} onChange={event => setArkGuideDraft(current => ({ ...current, recommendedDino: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Recommended Tool<input value={arkGuideDraft.recommendedTool || ''} onChange={event => setArkGuideDraft(current => ({ ...current, recommendedTool: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  </div>
                  <label className="mt-4 block text-sm text-slate-300">Description<textarea value={arkGuideDraft.description || ''} onChange={event => setArkGuideDraft(current => ({ ...current, description: event.target.value }))} rows={4} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="text-sm text-slate-300">Image URL<input value={arkGuideDraft.imageUrl || ''} onChange={event => setArkGuideDraft(current => ({ ...current, imageUrl: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Thumbnail URL<input value={arkGuideDraft.thumbnailUrl || ''} onChange={event => setArkGuideDraft(current => ({ ...current, thumbnailUrl: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  </div>
                  <label className="mt-4 block text-sm text-slate-300">Tips<textarea value={arkGuideDraft.tipsText || ''} onChange={event => setArkGuideDraft(current => ({ ...current, tipsText: event.target.value }))} placeholder="One tip per line" rows={3} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  <div className="mt-4 grid gap-4 md:grid-cols-[1fr_120px]">
                    <label className="text-sm text-slate-300">Code Block<textarea value={arkGuideDraft.codeBlock || ''} onChange={event => setArkGuideDraft(current => ({ ...current, codeBlock: event.target.value }))} rows={3} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 font-mono text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="text-sm text-slate-300">Language<input value={arkGuideDraft.codeLanguage || ''} onChange={event => setArkGuideDraft(current => ({ ...current, codeLanguage: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  </div>
                  <label className="mt-4 block text-sm text-slate-300">Extra Fields<textarea value={arkGuideDraft.extraFieldsText || ''} onChange={event => setArkGuideDraft(current => ({ ...current, extraFieldsText: event.target.value }))} placeholder="Best map: Ragnarok&#10;Required items: Grapples" rows={3} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="text-sm text-slate-300">Footer<input value={arkGuideDraft.footerText || ''} onChange={event => setArkGuideDraft(current => ({ ...current, footerText: event.target.value }))} className="mt-2 w-full rounded-md border border-white/10 bg-[#151922] px-3 py-2 text-white outline-none focus:border-[#5865F2]" /></label>
                    <label className="flex items-center gap-2 pt-8 text-sm text-slate-300"><input type="checkbox" checked={arkGuideDraft.visible !== false} onChange={event => setArkGuideDraft(current => ({ ...current, visible: event.target.checked }))} /> Visible</label>
                  </div>
                  <div className="mt-5 flex gap-3">
                    <button onClick={saveArkGuide} className="rounded-md bg-emerald-500/20 px-4 py-2 text-sm font-bold text-emerald-200 hover:bg-emerald-500/30">Save Guide</button>
                    {selectedArkGuide && <button onClick={() => duplicateArkGuide(selectedArkGuide.guideId)} className="rounded-md bg-white/10 px-4 py-2 text-sm font-bold text-slate-200 hover:bg-white/15">Duplicate</button>}
                  </div>
                </div>

                <div className="rounded-md border border-white/10 bg-[#202431] p-5">
                  <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><Eye className="h-5 w-5 text-[#5865F2]" /> Discord Embed Preview</h2>
                  <div className="rounded-md border-l-4 p-4" style={{ borderColor: arkSettings.embedColor || '#5865F2', backgroundColor: '#151922' }}>
                    <div className="text-lg font-bold text-white">{arkGuideDraft.title || 'Guide title'}</div>
                    {(arkGuideDraft.subtitle || arkGuideDraft.questionText) && <div className="mt-1 text-sm text-slate-400">{arkGuideDraft.subtitle || arkGuideDraft.questionText}</div>}
                    <div className="mt-3 whitespace-pre-wrap text-sm text-slate-200">{arkGuideDraft.description || 'Guide description preview.'}</div>
                    {arkGuideDraft.coordinates && <div className="mt-2 text-sm text-slate-200">Go to coords: <span className="font-mono">{arkGuideDraft.coordinates}</span></div>}
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {arkGuideDraft.mapName && <div><div className="text-xs font-bold text-slate-400">Map</div><div className="text-sm">{arkGuideDraft.mapName}</div></div>}
                      {arkGuideDraft.locationName && <div><div className="text-xs font-bold text-slate-400">Location</div><div className="text-sm">{arkGuideDraft.locationName}</div></div>}
                      {arkGuideDraft.recommendedDino && <div><div className="text-xs font-bold text-slate-400">Recommended Dino</div><div className="text-sm">{arkGuideDraft.recommendedDino}</div></div>}
                      {arkGuideDraft.dangerLevel && <div><div className="text-xs font-bold text-slate-400">Danger</div><div className="text-sm">{arkGuideDraft.dangerLevel}</div></div>}
                    </div>
                    {arkGuideDraft.tipsText && <div className="mt-4"><div className="text-xs font-bold text-slate-400">Tips</div><ul className="mt-1 list-disc pl-5 text-sm text-slate-200">{textToList(arkGuideDraft.tipsText).map((tip, i) => <li key={i}>{tip}</li>)}</ul></div>}
                    {arkGuideDraft.imageUrl && <div className="mt-4 rounded-md border border-white/10 bg-black/20 p-3 text-xs text-slate-400">Image: {arkGuideDraft.imageUrl}</div>}
                    <div className="mt-4 text-xs text-slate-500">{arkGuideDraft.footerText || arkSettings.moduleTitle || 'T-0 ARK Database'}</div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
