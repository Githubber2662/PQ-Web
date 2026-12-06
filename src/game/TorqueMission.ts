export type TorqueMissionSummary = {
  id: string;
  fileName: string;
  format: 'mission' | 'mission script' | 'script';
  name: string;
  category: string;
  description: string;
  author: string;
  music: string;
  level: string;
  gems: string;
  objectCount: number;
  startPads: number;
  finishPads: number;
  hasMissionLoader: boolean;
};

const FIELD_NAMES = ['name', 'type', 'desc', 'description', 'artist', 'author', 'music', 'level', 'gems'] as const;

function unquote(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

/**
 * Reads the small, declarative subset of TorqueScript used for mission metadata.
 * This deliberately never evaluates TorqueScript or instantiates game objects.
 */
export function parseTorqueMission(fileName: string, source: string): TorqueMissionSummary {
  if (source.length > 2_000_000) throw new Error('Choose a TorqueScript file smaller than 2 MB.');

  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (!['mis', 'mcs', 'cs'].includes(extension)) {
    throw new Error('Choose a .mis, .mcs, or .cs TorqueScript file.');
  }

  const fields: Record<string, string> = {};
  const fieldPattern = new RegExp(`\\b(${FIELD_NAMES.join('|')})\\s*=\\s*"((?:\\\\.|[^"\\\\])*)"\\s*;`, 'gi');
  for (const match of source.matchAll(fieldPattern)) {
    const key = match[1].toLowerCase();
    if (fields[key] === undefined) fields[key] = unquote(match[2]);
  }

  const objectNames = [...source.matchAll(/\bnew\s+[\w:]+\s*\(\s*([\w]*)\s*\)\s*\{/g)];
  const countDatablock = (name: string) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [...source.matchAll(new RegExp(`\\bdataBlock\\s*=\\s*"${escaped}"\\s*;`, 'gi'))].length;
  };

  const baseName = fileName.replace(/\.(mis|mcs|cs)$/i, '').replace(/[_-]+/g, ' ').trim();
  const format: TorqueMissionSummary['format'] = extension === 'mis' ? 'mission' :
    extension === 'mcs' ? 'mission script' : 'script';
  const infoName = fields.name?.trim();
  const hasMissionLoader = /function\s+[\w:]+_LoadMission\s*\(/i.test(source);

  return {
    id: `${fileName.toLowerCase()}-${source.length}`,
    fileName,
    format,
    name: infoName || baseName || 'Imported TorqueScript',
    category: fields.type || (extension === 'mis' ? 'Mission' : 'Imported'),
    description: fields.desc || fields.description || (hasMissionLoader
      ? 'TorqueScript mission metadata found. Gameplay scripts are inspected, not executed.'
      : 'TorqueScript file imported for safe metadata inspection.'),
    author: fields.artist || fields.author || 'Unknown',
    music: fields.music || '—',
    level: fields.level || '—',
    gems: fields.gems || '—',
    objectCount: objectNames.length,
    startPads: countDatablock('StartPad_PQ') + countDatablock('StartPad'),
    finishPads: countDatablock('EndPad_PQ') + countDatablock('EndPad'),
    hasMissionLoader
  };
}

const STORAGE_KEY = 'pq-web-torque-missions';

export function readImportedMissions(): TorqueMissionSummary[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isMissionSummary) : [];
  } catch {
    return [];
  }
}

export function saveImportedMission(mission: TorqueMissionSummary): TorqueMissionSummary[] {
  const missions = [mission, ...readImportedMissions().filter((entry) => entry.id !== mission.id)].slice(0, 20);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(missions));
  return missions;
}

function isMissionSummary(value: unknown): value is TorqueMissionSummary {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<TorqueMissionSummary>;
  return typeof entry.id === 'string' && typeof entry.fileName === 'string' &&
    typeof entry.name === 'string' && typeof entry.format === 'string';
}
