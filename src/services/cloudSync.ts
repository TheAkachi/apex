import {
  DEFAULT_SETTINGS,
  type ApexSnapshot,
  type CalendarEvent,
  type DailyPrioritiesRecord,
  type StudySession,
} from '../types/models';

const CLOUD_CONFIG_KEY = 'apex_cloud_config_v1';
const CLOUD_TOMBSTONES_KEY = 'apex_cloud_tombstones_v1';
const GIST_FILENAME = 'apex-cloud-sync.json';

export interface CloudSyncConfig {
  enabled: boolean;
  githubToken: string;
  gistId: string;
  lastSyncedAt: string | null;
}

export interface CloudPayload extends ApexSnapshot {
  updatedAt: string;
  deletedIds?: string[];
}

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export function getCloudConfig(): CloudSyncConfig {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) {
      return { enabled: false, githubToken: '', gistId: '', lastSyncedAt: null };
    }
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.githubToken),
      githubToken: parsed.githubToken ?? '',
      gistId: parsed.gistId ?? '',
      lastSyncedAt: parsed.lastSyncedAt ?? null,
    };
  } catch {
    return { enabled: false, githubToken: '', gistId: '', lastSyncedAt: null };
  }
}

export function saveCloudConfig(config: CloudSyncConfig): void {
  try {
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function disconnectCloud(): void {
  try {
    localStorage.removeItem(CLOUD_CONFIG_KEY);
  } catch {
    // ignore
  }
}

export function getLocalTombstones(): string[] {
  try {
    const raw = localStorage.getItem(CLOUD_TOMBSTONES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function recordDeletedId(id: string): void {
  try {
    const current = getLocalTombstones();
    if (!current.includes(id)) {
      const next = [...current.slice(-300), id];
      localStorage.setItem(CLOUD_TOMBSTONES_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore
  }
}

function saveTombstones(ids: string[]): void {
  try {
    localStorage.setItem(CLOUD_TOMBSTONES_KEY, JSON.stringify(ids.slice(-300)));
  } catch {
    // ignore
  }
}

/**
 * Mescla de forma inteligente os dados locais (PC ou Celular) com os dados da nuvem,
 * respeitando exclusões (tombstones) e preservando registros novos de ambos os aparelhos.
 */
export function mergeCloudPayloads(
  local: ApexSnapshot,
  remote: CloudPayload | null,
  preferRemoteSettings = false
): { merged: CloudPayload; changedLocally: boolean } {
  const localTombstones = getLocalTombstones();
  if (!remote || remote.version !== 1) {
    const payload: CloudPayload = {
      ...local,
      updatedAt: new Date().toISOString(),
      deletedIds: localTombstones,
    };
    return { merged: payload, changedLocally: false };
  }

  const deletedSet = new Set<string>([
    ...localTombstones,
    ...(Array.isArray(remote.deletedIds) ? remote.deletedIds : []),
  ]);
  const mergedDeletedIds = Array.from(deletedSet).slice(-300);
  saveTombstones(mergedDeletedIds);

  // 1. Mesclar Sessões por ID (mantém a que tiver maior duração ou timestamp mais recente)
  const sessionsMap = new Map<string, StudySession>();
  for (const s of remote.sessions ?? []) {
    if (!deletedSet.has(s.id)) {
      sessionsMap.set(s.id, s);
    }
  }
  for (const s of local.sessions ?? []) {
    if (deletedSet.has(s.id)) continue;
    const existing = sessionsMap.get(s.id);
    if (!existing) {
      sessionsMap.set(s.id, s);
    } else {
      const localNewer = (s.completedAt ?? '') >= (existing.completedAt ?? '');
      sessionsMap.set(s.id, localNewer ? s : existing);
    }
  }
  const mergedSessions = Array.from(sessionsMap.values()).sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt)
  );

  // 2. Mesclar Pendências / Eventos por ID
  const eventsMap = new Map<string, CalendarEvent>();
  for (const ev of remote.events ?? []) {
    if (!deletedSet.has(ev.id)) {
      eventsMap.set(ev.id, ev);
    }
  }
  for (const ev of local.events ?? []) {
    if (deletedSet.has(ev.id)) continue;
    const existing = eventsMap.get(ev.id);
    if (!existing) {
      eventsMap.set(ev.id, ev);
    } else {
      // Se um dos lados marcou como concluído, preserva o estado mais atualizado
      eventsMap.set(ev.id, preferRemoteSettings ? existing : ev);
    }
  }
  const mergedEvents = Array.from(eventsMap.values()).sort((a, b) =>
    `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)
  );

  // 3. Mesclar Metas Diárias (Prioridades) por data e ID do item (sem limite de 3 itens)
  const prioMap = new Map<string, DailyPrioritiesRecord>();
  for (const rec of remote.priorities ?? []) {
    const filtered = (rec.items ?? []).filter((i) => !deletedSet.has(i.id));
    if (filtered.length > 0) {
      prioMap.set(rec.date, { date: rec.date, items: filtered });
    }
  }
  for (const rec of local.priorities ?? []) {
    const localFiltered = (rec.items ?? []).filter((i) => !deletedSet.has(i.id));
    const existing = prioMap.get(rec.date);
    if (!existing) {
      if (localFiltered.length > 0) {
        prioMap.set(rec.date, { date: rec.date, items: localFiltered });
      }
    } else {
      const itemMap = new Map(existing.items.map((i) => [i.id, i]));
      for (const item of localFiltered) {
        const prev = itemMap.get(item.id);
        if (!prev) {
          itemMap.set(item.id, item);
        } else {
          const localNewer = (item.updatedAt ?? '') >= (prev.updatedAt ?? '');
          itemMap.set(item.id, localNewer ? item : prev);
        }
      }
      prioMap.set(rec.date, {
        date: rec.date,
        items: Array.from(itemMap.values()),
      });
    }
  }
  const mergedPriorities = Array.from(prioMap.values());

  // 4. Mesclar Categorias Personalizadas, Metas Fixas e Configurações
  const customCats = Array.from(
    new Set([
      ...(remote.settings?.customCategories ?? []),
      ...(local.settings?.customCategories ?? []),
    ])
  );
  const customLinksMap = new Map<string, NonNullable<typeof local.settings.customAudioLinks>[0]>();
  for (const l of remote.settings?.customAudioLinks ?? []) {
    if (!deletedSet.has(l.id)) customLinksMap.set(l.id, l);
  }
  for (const l of local.settings?.customAudioLinks ?? []) {
    if (!deletedSet.has(l.id)) customLinksMap.set(l.id, l);
  }
  const recurringGoalsMap = new Map<
    string,
    NonNullable<typeof local.settings.recurringDailyGoals>[0]
  >();
  for (const g of remote.settings?.recurringDailyGoals ?? []) {
    if (!deletedSet.has(g.id)) recurringGoalsMap.set(g.id, g);
  }
  for (const g of local.settings?.recurringDailyGoals ?? []) {
    if (!deletedSet.has(g.id)) recurringGoalsMap.set(g.id, g);
  }

  const baseSettings = preferRemoteSettings
    ? { ...DEFAULT_SETTINGS, ...local.settings, ...remote.settings }
    : { ...DEFAULT_SETTINGS, ...remote.settings, ...local.settings };

  const mergedSettings = {
    ...baseSettings,
    customCategories: customCats,
    customAudioLinks: Array.from(customLinksMap.values()),
    recurringDailyGoals: Array.from(recurringGoalsMap.values()),
  };

  const changedLocally =
    mergedSessions.length !== local.sessions.length ||
    mergedEvents.length !== local.events.length ||
    mergedPriorities.length !== local.priorities.length ||
    preferRemoteSettings;

  return {
    merged: {
      version: 1,
      exportedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sessions: mergedSessions,
      events: mergedEvents,
      priorities: mergedPriorities,
      settings: mergedSettings,
      deletedIds: mergedDeletedIds,
    },
    changedLocally,
  };
}

async function findExistingApexGist(token: string): Promise<string | null> {
  const res = await fetch('https://api.github.com/gists?per_page=50', {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    throw new Error('Token do GitHub inválido ou sem permissão de Gist.');
  }
  const list = (await res.json()) as {
    id: string;
    files?: Record<string, { filename?: string }>;
  }[];
  const match = list.find((g) => g.files && Boolean(g.files[GIST_FILENAME]));
  return match?.id ?? null;
}

/**
 * Sincroniza o estado local com um GitHub Gist privado do próprio usuário.
 * Se o Gist ainda não existir (ou se o usuário entrou pelo celular apenas com o Token),
 * localiza automaticamente o Gist existente ou cria um novo Gist secreto.
 */
export async function syncWithGitHubGist(
  localSnapshot: ApexSnapshot,
  config: CloudSyncConfig,
  preferRemoteSettings = false
): Promise<{
  merged: CloudPayload;
  gistId: string;
  syncedAt: string;
  changedLocally: boolean;
}> {
  const token = config.githubToken.trim();
  if (!token) {
    throw new Error('Informe seu Token do GitHub para sincronizar.');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  let gistId = config.gistId.trim();
  if (!gistId) {
    gistId = (await findExistingApexGist(token)) ?? '';
  }

  let remotePayload: CloudPayload | null = null;

  if (gistId) {
    const getRes = await fetch(`https://api.github.com/gists/${gistId}`, { headers });
    if (getRes.ok) {
      const gistData = (await getRes.json()) as {
        files?: Record<string, { content?: string }>;
      };
      const fileContent = gistData.files?.[GIST_FILENAME]?.content;
      if (fileContent) {
        try {
          remotePayload = JSON.parse(fileContent) as CloudPayload;
        } catch {
          remotePayload = null;
        }
      }
    } else if (getRes.status === 404) {
      gistId = '';
    } else {
      throw new Error('Falha ao acessar Gist de sincronização no GitHub.');
    }
  }

  const { merged, changedLocally } = mergeCloudPayloads(
    localSnapshot,
    remotePayload,
    preferRemoteSettings
  );

  const body = JSON.stringify({
    description: 'Apex PWA — Sincronização Privada na Nuvem (PC & Celular)',
    public: false,
    files: {
      [GIST_FILENAME]: {
        content: JSON.stringify(merged, null, 2),
      },
    },
  });

  const writeUrl = gistId
    ? `https://api.github.com/gists/${gistId}`
    : 'https://api.github.com/gists';
  const writeMethod = gistId ? 'PATCH' : 'POST';

  const writeRes = await fetch(writeUrl, {
    method: writeMethod,
    headers,
    body,
  });

  if (!writeRes.ok) {
    throw new Error('Não foi possível salvar os dados no GitHub Gist. Verifique a permissão "gist" do token.');
  }

  const savedGist = (await writeRes.json()) as { id: string };
  const syncedAt = new Date().toISOString();

  return {
    merged,
    gistId: savedGist.id,
    syncedAt,
    changedLocally,
  };
}
