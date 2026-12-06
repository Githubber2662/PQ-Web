export type TorqueObject = {
  className: string;
  name: string;
  dataBlock: string;
  position: string;
  rotation: string;
  scale: string;
  shapeName: string;
  interiorFile: string;
  properties: Record<string, string>;
};

export type TorqueMissionDocument = {
  format: 'pq-web-torque-mission';
  sourceFile: string;
  sourceExtension: 'mis' | 'mcs' | 'cs';
  metadata: TorqueMissionSummary;
  objects: TorqueObject[];
  conversion: {
    parser: 'safe-declarative-subset';
    executed: false;
    unsupported: string[];
  };
};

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
const SIMPLE_PROPERTY = /(?:^|[;{}\n])\s*([A-Za-z_$][\w$]*(?:\[[^\]]+\])?)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;\s{}]+))\s*;/g;
const OBJECT_START = /\bnew\s+([A-Za-z_][\w:]*)\s*\(\s*([A-Za-z_][\w]*|)\s*\)\s*\{/g;

function unquote(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

function findBlockEnd(source: string, openBrace: number): number {
  let depth = 0;
  let quote = '';
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let i = openBrace; i < source.length; i++) {
    const char = source[i];
    const next = source[i + 1];

    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') { blockComment = false; i++; }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '/' && next === '/') { lineComment = true; i++; continue; }
    if (char === '/' && next === '*') { blockComment = true; i++; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '{') depth++;
    if (char === '}' && --depth === 0) return i;
  }
  return -1;
}

function parseObjects(source: string): TorqueObject[] {
  const objects: TorqueObject[] = [];
  const starts = source.matchAll(OBJECT_START);

  for (const match of starts) {
    const openBrace = match.index! + match[0].lastIndexOf('{');
    const closeBrace = findBlockEnd(source, openBrace);
    if (closeBrace < 0) continue;
    const body = source.slice(openBrace + 1, closeBrace);
    const properties: Record<string, string> = {};
    for (const property of body.matchAll(SIMPLE_PROPERTY)) {
      const key = property[1];
      if (key && properties[key] === undefined) properties[key] = unquote(property[2] ?? property[3] ?? '');
    }
    objects.push({
      className: match[1],
      name: match[2] || '',
      dataBlock: properties.dataBlock ?? '',
      position: properties.position ?? '',
      rotation: properties.rotation ?? '',
      scale: properties.scale ?? '',
      shapeName: properties.shapeName ?? '',
      interiorFile: properties.interiorFile ?? '',
      properties
    });
  }

  return objects;
}

/**
 * Converts a safe, declarative subset of TorqueScript to a JSON mission model.
 * It does not evaluate functions, execute scripts, or load engine objects.
 */
export function convertTorqueMission(fileName: string, source: string): TorqueMissionDocument {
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

  const objects = parseObjects(source);
  const countDatablock = (name: string) => objects.filter((object) => object.dataBlock.toLowerCase() === name.toLowerCase()).length;
  const baseName = fileName.replace(/\.(mis|mcs|cs)$/i, '').replace(/[_-]+/g, ' ').trim();
  const format: TorqueMissionSummary['format'] = extension === 'mis' ? 'mission' :
    extension === 'mcs' ? 'mission script' : 'script';
  const hasMissionLoader = /function\s+[\w:]+_LoadMission\s*\(/i.test(source);
  const unsupported: string[] = [];
  if (/\beval\s*\(/i.test(source)) unsupported.push('dynamic eval');
  if (/\bexec\s*\(/i.test(source)) unsupported.push('external script execution');
  if (/\bfunction\s+[\w:]+\s*\(/i.test(source)) unsupported.push('TorqueScript functions');
  if (/\bnew\s+(?:Trigger|PathedInterior|Path|Marker)\s*\(/i.test(source)) unsupported.push('interactive triggers and moving paths');
  if (objects.some((object) => object.interiorFile || object.shapeName)) unsupported.push('DTS/DIF 3D assets');

  const metadata: TorqueMissionSummary = {
    id: `${fileName.toLowerCase()}-${source.length}`,
    fileName,
    format,
    name: fields.name?.trim() || baseName || 'Imported TorqueScript',
    category: fields.type || (extension === 'mis' ? 'Mission' : 'Imported'),
    description: fields.desc || fields.description || (hasMissionLoader
      ? 'TorqueScript mission metadata found. Supported object declarations were converted to JSON.'
      : 'TorqueScript file imported for safe metadata inspection.'),
    author: fields.artist || fields.author || 'Unknown',
    music: fields.music || '—',
    level: fields.level || '—',
    gems: fields.gems || '—',
    objectCount: objects.length,
    startPads: countDatablock('StartPad_PQ') + countDatablock('StartPad'),
    finishPads: countDatablock('EndPad_PQ') + countDatablock('EndPad'),
    hasMissionLoader
  };

  return {
    format: 'pq-web-torque-mission',
    sourceFile: fileName,
    sourceExtension: extension as TorqueMissionDocument['sourceExtension'],
    metadata,
    objects,
    conversion: { parser: 'safe-declarative-subset', executed: false, unsupported }
  };
}

export const parseTorqueMission = (fileName: string, source: string): TorqueMissionSummary =>
  convertTorqueMission(fileName, source).metadata;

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
