import { ContactType, DEFAULT_IGROUP_CITIES } from '@/types/hangout';

const CITY_PREFIX = 'city:';
const CONTACTED_PREFIX = 'igrupo_contacted:';
const CONTACTED_AT_PREFIX = 'igrupo_contacted_at:';
const CONTACTED_BY_PREFIX = 'igrupo_contacted_by:';
const GROUP_ID_PREFIX = 'igrupo_id:';
const CONTACT_TYPE_PREFIX = 'contact_type:';

export const CONTACT_TYPE_OPTIONS: {
  value: ContactType;
  label: string;
  shortLabel: string;
  emoji: string;
  badgeClass: string;
  activeClass: string;
}[] = [
  {
    value: 'visitante',
    label: 'Visitante',
    shortLabel: 'Visitante',
    emoji: '👋',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30',
    activeClass: 'border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-600/25',
  },
  {
    value: 'aceitou_jesus',
    label: 'Aceitou Jesus',
    shortLabel: 'Aceitou Jesus',
    emoji: '❤️',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30',
    activeClass: 'border-rose-600 bg-rose-600 text-white shadow-md shadow-rose-600/25',
  },
  {
    value: 'batismo',
    label: 'Decidiu se Batizar',
    shortLabel: 'Batismo',
    emoji: '💧',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/30',
    activeClass: 'border-cyan-600 bg-cyan-600 text-white shadow-md shadow-cyan-600/25',
  },
  {
    value: 'reconciliacao',
    label: 'Se Reconciliou',
    shortLabel: 'Reconciliação',
    emoji: '🕊️',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30',
    activeClass: 'border-purple-600 bg-purple-600 text-white shadow-md shadow-purple-600/25',
  },
];

const CONTACT_TYPE_ORDER: ContactType[] = ['visitante', 'aceitou_jesus', 'reconciliacao', 'batismo'];

/** Lê uma ou várias opções de contato ("visitante,aceitou_jesus") e devolve a lista sem repetição */
export function parseContactTypes(value?: string | string[] | null): ContactType[] {
  const raw = Array.isArray(value) ? value : String(value || '').split(',');
  const found = new Set<ContactType>();
  for (const item of raw) {
    const v = String(item || '').trim();
    if (v === 'visitante' || v === 'aceitou_jesus' || v === 'batismo' || v === 'reconciliacao') {
      found.add(v);
    }
  }
  const list = CONTACT_TYPE_ORDER.filter((t) => found.has(t));
  return list.length > 0 ? list : ['visitante'];
}

export function normalizeContactType(value?: string | null): ContactType {
  if (value && value.includes(',')) return parseContactTypes(value)[0];
  if (
    value === 'visitante' ||
    value === 'aceitou_jesus' ||
    value === 'batismo' ||
    value === 'reconciliacao'
  ) {
    return value;
  }
  return 'visitante';
}

export function normalizeRegionText(value?: string | null): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferCityFromNeighborhood(neighborhood?: string | null, knownCities: string[] = [...DEFAULT_IGROUP_CITIES]): string | undefined {
  const normN = normalizeRegionText(neighborhood);
  if (!normN) return undefined;
  for (const city of knownCities) {
    const normC = normalizeRegionText(city);
    if (normC && (normN === normC || normN.includes(normC))) {
      return city;
    }
  }
  return undefined;
}

export interface VisitorRegionMeta {
  city?: string;
  contact_type: ContactType;
  contact_types: ContactType[];
  igrupo_contacted: boolean;
  igrupo_contacted_at?: string;
  igrupo_contacted_by?: string;
  igrupo_contacted_group_id?: string;
}

export function extractVisitorRegionMeta(
  row: {
    interests?: string[] | null;
    neighborhood?: string | null;
    contacted_by_integration?: boolean | null;
  },
  knownCities: string[] = [...DEFAULT_IGROUP_CITIES]
): VisitorRegionMeta {
  const interests = Array.isArray(row.interests) ? row.interests : [];
  let city: string | undefined;
  let contactTypes: ContactType[] = ['visitante'];
  let contactedFromTag: boolean | undefined;
  let contactedAt: string | undefined;
  let contactedBy: string | undefined;
  let groupId: string | undefined;

  for (const item of interests) {
    if (typeof item !== 'string') continue;
    if (item.startsWith(CITY_PREFIX)) {
      const val = item.slice(CITY_PREFIX.length).trim();
      if (val) city = val;
    } else if (item.startsWith(CONTACT_TYPE_PREFIX)) {
      contactTypes = parseContactTypes(item.slice(CONTACT_TYPE_PREFIX.length).trim());
    } else if (item.startsWith(CONTACTED_PREFIX)) {
      contactedFromTag = item.slice(CONTACTED_PREFIX.length).trim() === 'true';
    } else if (item.startsWith(CONTACTED_AT_PREFIX)) {
      const val = item.slice(CONTACTED_AT_PREFIX.length).trim();
      if (val) contactedAt = val;
    } else if (item.startsWith(CONTACTED_BY_PREFIX)) {
      const val = item.slice(CONTACTED_BY_PREFIX.length).trim();
      if (val) contactedBy = val;
    } else if (item.startsWith(GROUP_ID_PREFIX)) {
      const val = item.slice(GROUP_ID_PREFIX.length).trim();
      if (val) groupId = val;
    }
  }

  if (!city) {
    city = inferCityFromNeighborhood(row.neighborhood, knownCities);
  }

  return {
    city,
    contact_type: contactTypes[0],
    contact_types: contactTypes,
    igrupo_contacted: Boolean(row.contacted_by_integration) || Boolean(contactedFromTag),
    igrupo_contacted_at: contactedAt,
    igrupo_contacted_by: contactedBy,
    igrupo_contacted_group_id: groupId,
  };
}

export function mergeVisitorRegionInterests(
  existingInterests: string[] | null | undefined,
  updates: {
    city?: string | null;
    contact_type?: ContactType;
    contact_types?: ContactType[];
    igrupo_contacted?: boolean;
    igrupo_contacted_at?: string | null;
    igrupo_contacted_by?: string | null;
    igrupo_contacted_group_id?: string | null;
  }
): string[] {
  const current = Array.isArray(existingInterests) ? existingInterests : [];
  const next = new Map<string, string>();
  const plainTags: string[] = [];

  for (const item of current) {
    if (typeof item !== 'string') continue;
    if (item.startsWith(CITY_PREFIX)) next.set(CITY_PREFIX, item);
    else if (item.startsWith(CONTACT_TYPE_PREFIX)) next.set(CONTACT_TYPE_PREFIX, item);
    else if (item.startsWith(CONTACTED_PREFIX)) next.set(CONTACTED_PREFIX, item);
    else if (item.startsWith(CONTACTED_AT_PREFIX)) next.set(CONTACTED_AT_PREFIX, item);
    else if (item.startsWith(CONTACTED_BY_PREFIX)) next.set(CONTACTED_BY_PREFIX, item);
    else if (item.startsWith(GROUP_ID_PREFIX)) next.set(GROUP_ID_PREFIX, item);
    else plainTags.push(item);
  }

  if (updates.city !== undefined) {
    const trimmed = (updates.city || '').trim();
    if (trimmed) next.set(CITY_PREFIX, `${CITY_PREFIX}${trimmed}`);
    else next.delete(CITY_PREFIX);
  }

  if (updates.contact_types !== undefined && updates.contact_types.length > 0) {
    next.set(CONTACT_TYPE_PREFIX, `${CONTACT_TYPE_PREFIX}${parseContactTypes(updates.contact_types).join(',')}`);
  } else if (updates.contact_type !== undefined) {
    next.set(CONTACT_TYPE_PREFIX, `${CONTACT_TYPE_PREFIX}${normalizeContactType(updates.contact_type)}`);
  }

  if (updates.igrupo_contacted !== undefined) {
    next.set(CONTACTED_PREFIX, `${CONTACTED_PREFIX}${updates.igrupo_contacted ? 'true' : 'false'}`);
    if (!updates.igrupo_contacted) {
      next.delete(CONTACTED_AT_PREFIX);
      next.delete(CONTACTED_BY_PREFIX);
      next.delete(GROUP_ID_PREFIX);
    }
  }

  if (updates.igrupo_contacted_at !== undefined) {
    const trimmed = (updates.igrupo_contacted_at || '').trim();
    if (trimmed) next.set(CONTACTED_AT_PREFIX, `${CONTACTED_AT_PREFIX}${trimmed}`);
    else next.delete(CONTACTED_AT_PREFIX);
  }

  if (updates.igrupo_contacted_by !== undefined) {
    const trimmed = (updates.igrupo_contacted_by || '').trim();
    if (trimmed) next.set(CONTACTED_BY_PREFIX, `${CONTACTED_BY_PREFIX}${trimmed}`);
    else next.delete(CONTACTED_BY_PREFIX);
  }

  if (updates.igrupo_contacted_group_id !== undefined) {
    const trimmed = (updates.igrupo_contacted_group_id || '').trim();
    if (trimmed) next.set(GROUP_ID_PREFIX, `${GROUP_ID_PREFIX}${trimmed}`);
    else next.delete(GROUP_ID_PREFIX);
  }

  return [...plainTags, ...Array.from(next.values())];
}

export function isNeighborhoodMatch(visitorNeighborhood?: string | null, groupNeighborhood?: string | null): boolean {
  const vn = normalizeRegionText(visitorNeighborhood);
  const gn = normalizeRegionText(groupNeighborhood);
  if (!vn || !gn) return false;
  if (vn === gn) return true;
  if (vn.length >= 4 && gn.length >= 4) {
    return vn.includes(gn) || gn.includes(vn);
  }
  return false;
}
