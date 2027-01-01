// ANXHORA sync document client for the web player.
//
// Same document the Android app keeps in Supabase user_metadata under
// `anxhify_sync` (v2): every entry carries its own timestamp `t`, so a merge is
// last-writer-wins per entry and both sides can push without clobbering the other.
//
//   { v: 2, updatedAt, prefs: { name: { t, b|i|f|s } }, likes: { id: t },
//     playCounts: { id: [t, n] }, playlists: { id: { t, name, songs: [[id, title]] } },
//     history: { key: [t, n] }, searches: { q: t }, recognitions: { key: [t, title, artist] },
//     speedDial: { id: { t, title, type, createDate, ... } },
//     badges: { id: t } }
//
// `badges` is the limited-edition award list (NEW ERA 2027): one entry per
// badge the account holds, stamped when it was unlocked. Nothing removes one,
// so the merge is an earliest-stamp-wins union and an unlock is written once.

import { ANXHORA_SUPABASE_ANON_KEY, ANXHORA_SUPABASE_URL } from './config';
import type { AnxhoraSession } from './session';

export const METADATA_DOC_KEY = 'anxhify_sync';
export const DOC_VERSION = 2;
const LOCAL_KEY = 'anxhify.sync.v2';
const SECTION_PREFS = 'prefs';
const SECTION_LIKES = 'likes';
const SECTION_PLAYCOUNTS = 'playCounts';
const SECTION_PLAYLISTS = 'playlists';
const SECTION_HISTORY = 'history';
const SECTION_SEARCHES = 'searches';
const SECTION_RECOGNITIONS = 'recognitions';
const SECTION_SPEEDDIAL = 'speedDial';
const SECTION_BADGES = 'badges';

export interface SyncDoc {
  v: number;
  updatedAt: number;
  omitted?: string[];
  prefs?: Record<string, { t: number; b?: boolean; i?: number; f?: number; s?: string }>;
  likes?: Record<string, number>;
  playCounts?: Record<string, [number, number]>;
  playlists?: Record<string, { t: number; name: string; songs: [string, string][] }>;
  history?: Record<string, [number, number]>;
  searches?: Record<string, number>;
  recognitions?: Record<string, [number, string, string]>;
  speedDial?: Record<string, Record<string, unknown>>;
  /** Limited-edition awards the account holds: badge id -> unlock stamp. */
  badges?: Record<string, number>;
  [k: string]: unknown;
}

/** Records a limited-edition badge in this device's document. False when it was already there. */
export function recordLocalBadge(id: string): boolean {
  const doc = readLocalDoc();
  if (doc.badges?.[id]) return false;
  const t = Date.now();
  doc.badges = { ...(doc.badges ?? {}), [id]: t };
  doc.updatedAt = Math.max(doc.updatedAt ?? 0, t);
  writeLocalDoc(doc);
  return true;
}

/** When the badge was unlocked on this device (or the account), or null. */
export function localBadgeTime(id: string): number | null {
  const t = readLocalDoc().badges?.[id];
  return typeof t === 'number' && t > 0 ? t : null;
}

function emptyDoc(): SyncDoc {
  return { v: DOC_VERSION, updatedAt: 0 };
}

export function readLocalDoc(): SyncDoc {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return emptyDoc();
    const d = JSON.parse(raw) as SyncDoc;
    return d && typeof d === 'object' ? d : emptyDoc();
  } catch {
    return emptyDoc();
  }
}

export function writeLocalDoc(doc: SyncDoc): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(doc));
  } catch {
    /* ignore */
  }
}

/** Record a preference change made on the web side (timestamped now). */
export function recordLocalPref(name: string, value: string | number | boolean): void {
  const doc = readLocalDoc();
  const prefs = doc.prefs ?? {};
  const t = Date.now();
  const entry: { t: number; b?: boolean; i?: number; f?: number; s?: string } = { t };
  if (typeof value === 'boolean') entry.b = value;
  else if (typeof value === 'number') {
    if (Number.isInteger(value)) entry.i = value;
    else entry.f = value;
  } else entry.s = value;
  prefs[name] = entry;
  doc.prefs = prefs;
  doc.updatedAt = t;
  writeLocalDoc(doc);
}

function mergeSection<T>(
  local: Record<string, T> | undefined,
  remote: Record<string, T> | undefined,
  stamp: (v: T) => number,
): Record<string, T> {
  const out: Record<string, T> = { ...(remote ?? {}) };
  for (const [k, v] of Object.entries(local ?? {})) {
    const rv = out[k];
    if (rv === undefined || stamp(v) >= stamp(rv)) out[k] = v;
  }
  return out;
}

/** Last-writer-wins merge, per entry, per section. */
export function mergeDocs(local: SyncDoc, remote: SyncDoc): SyncDoc {
  const out: SyncDoc = { ...remote, v: Math.max(local.v ?? 0, remote.v ?? 0, DOC_VERSION) };
  const prefs = mergeSection(local.prefs, remote.prefs, (v) => v.t);
  if (Object.keys(prefs).length) out.prefs = prefs;
  const likes = mergeSection(local.likes, remote.likes, (v) => v);
  if (Object.keys(likes).length) out.likes = likes;
  const playCounts = mergeSection(local.playCounts, remote.playCounts, (v) => v[0]);
  if (Object.keys(playCounts).length) out.playCounts = playCounts;
  const playlists = mergeSection(local.playlists, remote.playlists, (v) => v.t);
  if (Object.keys(playlists).length) out.playlists = playlists;
  const history = mergeSection(local.history, remote.history, (v) => v[0]);
  if (Object.keys(history).length) out.history = history;
  const searches = mergeSection(local.searches, remote.searches, (v) => v);
  if (Object.keys(searches).length) out.searches = searches;
  const recognitions = mergeSection(local.recognitions, remote.recognitions, (v) => v[0]);
  if (Object.keys(recognitions).length) out.recognitions = recognitions;
  const speedDial = mergeSection(local.speedDial, remote.speedDial, (v) => Number(v.t ?? 0));
  if (Object.keys(speedDial).length) out.speedDial = speedDial;
  const badges = mergeSection(local.badges, remote.badges, (v) => v);
  if (Object.keys(badges).length) out.badges = badges;
  out.updatedAt = Math.max(local.updatedAt ?? 0, remote.updatedAt ?? 0);
  return out;
}

async function authed(session: AnxhoraSession, init?: RequestInit): Promise<Response> {
  return fetch(`${ANXHORA_SUPABASE_URL}/auth/v1/user`, {
    ...init,
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      apikey: ANXHORA_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
}

export interface SyncResult {
  ok: boolean;
  pushed: boolean;
  at: number;
  error?: string;
}

/** Pull → merge → push. Safe to call repeatedly; a no-op push is skipped. */
export async function syncAnxhora(session: AnxhoraSession): Promise<SyncResult> {
  const at = Date.now();
  try {
    const res = await authed(session);
    if (!res.ok) return { ok: false, pushed: false, at, error: `read ${res.status}` };
    const user = (await res.json()) as { user_metadata?: Record<string, unknown> };
    const metadata = user.user_metadata ?? {};
    const remote = (metadata[METADATA_DOC_KEY] as SyncDoc | undefined) ?? emptyDoc();
    if ((remote.v ?? 0) > DOC_VERSION) return { ok: false, pushed: false, at, error: 'newer doc' };

    const local = readLocalDoc();
    const merged = mergeDocs(local, remote);
    writeLocalDoc(merged);

    const remoteStr = JSON.stringify(remote);
    const mergedStr = JSON.stringify(merged);
    if (mergedStr === remoteStr) return { ok: true, pushed: false, at };

    const put = await authed(session, {
      method: 'PUT',
      body: JSON.stringify({ data: { ...metadata, [METADATA_DOC_KEY]: merged } }),
    });
    if (!put.ok) return { ok: false, pushed: false, at, error: `write ${put.status}` };
    return { ok: true, pushed: true, at };
  } catch (e) {
    return { ok: false, pushed: false, at, error: e instanceof Error ? e.message : 'network' };
  }
}

/** Read the remote document (no push). */
export async function pullAnxhoraDoc(session: AnxhoraSession): Promise<SyncDoc | null> {
  try {
    const res = await authed(session);
    if (!res.ok) return null;
    const user = (await res.json()) as { user_metadata?: Record<string, unknown> };
    return (user.user_metadata?.[METADATA_DOC_KEY] as SyncDoc | undefined) ?? emptyDoc();
  } catch {
    return null;
  }
}
