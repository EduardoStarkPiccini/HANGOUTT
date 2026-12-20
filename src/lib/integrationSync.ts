import type { SupabaseClient } from '@supabase/supabase-js';
import { INTEGRATION_PERIOD_MONTHS } from '@/lib/integrationSeed';

const VALID_MONTHS = new Set(INTEGRATION_PERIOD_MONTHS.map((m) => m.key));
const FALLBACK_MONTH = '2026-12';

function getCurrentSaoPauloMonth(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    if (y && m) {
      const key = `${y}-${m}`;
      if (VALID_MONTHS.has(key)) return key;
    }
  } catch {
    // fallback below
  }
  const nowMonth = new Date().toISOString().slice(0, 7);
  return VALID_MONTHS.has(nowMonth) ? nowMonth : FALLBACK_MONTH;
}

export function resolveIntegrationMonth(dateStr?: string | null): string {
  if (dateStr && dateStr.length >= 7) {
    const candidate = dateStr.slice(0, 7);
    if (VALID_MONTHS.has(candidate)) {
      return candidate;
    }
  }
  return getCurrentSaoPauloMonth();
}

export async function syncVisitorToIntegrationSheet(
  supabaseAdmin: SupabaseClient,
  visitor: {
    id: string;
    full_name: string;
    phone?: string | null;
    city?: string | null;
    neighborhood?: string | null;
    visit_date?: string | null;
  }
) {
  const month = resolveIntegrationMonth(visitor.visit_date);
  const name = String(visitor.full_name || '').trim();
  if (!name || !visitor.id) return null;

  // Garante idempotência para nunca duplicar o mesmo visitante na Integração
  const { data: existingVisitorRow } = await supabaseAdmin
    .from('shared_links')
    .select('id, resource_id, title, created_at')
    .like('token', `integration_row_%_vis_${visitor.id}`)
    .maybeSingle();

  if (existingVisitorRow) {
    return existingVisitorRow;
  }

  const { data: existingInMonth } = await supabaseAdmin
    .from('shared_links')
    .select('title')
    .eq('resource_id', month)
    .like('token', `integration_row_${month}_%`);

  let maxOrder = 0;
  for (const item of existingInMonth || []) {
    try {
      const parsed = item.title ? JSON.parse(item.title) : {};
      if (typeof parsed.order === 'number' && parsed.order > maxOrder) {
        maxOrder = parsed.order;
      }
    } catch {
      // ignore malformed row
    }
  }

  const regionParts = [visitor.city?.trim(), visitor.neighborhood?.trim()].filter(Boolean);
  const observation =
    regionParts.length > 0
      ? `Visitante novo • ${regionParts.join(' - ')}`
      : 'Visitante novo cadastrado';

  const rowPayload = {
    order: maxOrder + 1,
    name,
    phone: String(visitor.phone || '').trim(),
    ministry: '-',
    status: 'pendente' as const,
    observation,
    visitorId: visitor.id,
  };

  const token = `integration_row_${month}_vis_${visitor.id}`;

  const { data: inserted, error } = await supabaseAdmin
    .from('shared_links')
    .upsert(
      {
        token,
        type: 'service',
        resource_id: month,
        title: JSON.stringify(rowPayload),
        is_active: false,
      },
      { onConflict: 'token' }
    )
    .select('id, resource_id, title, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return inserted;
}
