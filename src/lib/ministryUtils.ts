export function normalizePersonName(name?: string | null): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseMinistryList(value?: string | string[] | null): string[] {
  if (!value) return [];
  const rawItems = Array.isArray(value) ? value : value.split(',');
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of rawItems) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}

export function formatMinistryList(ministries?: string[] | null): string {
  return parseMinistryList(ministries).join(', ');
}
