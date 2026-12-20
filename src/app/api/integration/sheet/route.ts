import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedLeader } from '@/lib/supabase/serverAuth';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  INITIAL_NOV_2026_INTEGRATION_ROWS,
  INTEGRATION_PERIOD_MONTHS,
  IntegrationSheetRow,
  IntegrationStatus,
} from '@/lib/integrationSeed';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const VALID_MONTHS = new Set(INTEGRATION_PERIOD_MONTHS.map((m) => m.key));

function getDefaultMonth(): string {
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
  return '2026-12';
}

const DEFAULT_MONTH = '2026-12';
const SEED_SENTINEL_TOKEN = 'integration_row_seed_2026_11_v1';
const LEGACY_SEED_SENTINEL_TOKEN = 'integration_row_seed_2026_12_v1';

function normalizeStatus(value: unknown): IntegrationStatus {
  if (
    value === 'pendente' ||
    value === 'integrado' ||
    value === 'nao_integrado' ||
    value === 'enviado'
  ) {
    return value;
  }
  return 'pendente';
}

function parseRow(record: {
  id: string;
  resource_id: string | null;
  title: string | null;
  created_at: string;
}): IntegrationSheetRow | null {
  try {
    const parsed = record.title ? JSON.parse(record.title) : {};
    return {
      id: record.id,
      month: record.resource_id || DEFAULT_MONTH,
      order: typeof parsed.order === 'number' ? parsed.order : 999,
      name: String(parsed.name || ''),
      phone: String(parsed.phone || ''),
      ministry: String(parsed.ministry || '-'),
      status: normalizeStatus(parsed.status),
      observation: String(parsed.observation || ''),
      visitorId: parsed.visitorId ? String(parsed.visitorId) : undefined,
      created_at: record.created_at,
    };
  } catch {
    return null;
  }
}

async function ensureNov2026Seeded() {
  const { data: sentinel } = await supabaseAdmin
    .from('shared_links')
    .select('id')
    .eq('token', SEED_SENTINEL_TOKEN)
    .maybeSingle();

  if (sentinel) return;

  // Se existiam registros iniciais semeados anteriormente em 2026-12, move para 2026-11
  const { data: legacyRows } = await supabaseAdmin
    .from('shared_links')
    .select('id, token')
    .eq('resource_id', '2026-12')
    .like('token', 'integration_row_2026-12_%');

  if (legacyRows && legacyRows.length > 0) {
    for (const row of legacyRows) {
      await supabaseAdmin
        .from('shared_links')
        .update({
          resource_id: '2026-11',
          token: row.token.replace('integration_row_2026-12_', 'integration_row_2026-11_'),
        })
        .eq('id', row.id);
    }
  } else {
    const { data: existingNovRows } = await supabaseAdmin
      .from('shared_links')
      .select('id')
      .eq('resource_id', '2026-11')
      .like('token', 'integration_row_2026-11_%')
      .limit(1);

    if (!existingNovRows || existingNovRows.length === 0) {
      const now = Date.now();
      const seedPayloads = INITIAL_NOV_2026_INTEGRATION_ROWS.map((row, idx) => ({
        token: `integration_row_2026-11_${String(idx + 1).padStart(3, '0')}_${crypto
          .randomBytes(4)
          .toString('hex')}`,
        type: 'service',
        resource_id: '2026-11',
        title: JSON.stringify(row),
        is_active: false,
        created_at: new Date(now + idx * 10).toISOString(),
      }));

      const { error: seedErr } = await supabaseAdmin.from('shared_links').insert(seedPayloads);
      if (seedErr) {
        throw new Error(seedErr.message);
      }
    }
  }

  await supabaseAdmin.from('shared_links').delete().eq('token', LEGACY_SEED_SENTINEL_TOKEN);

  await supabaseAdmin.from('shared_links').upsert(
    {
      token: SEED_SENTINEL_TOKEN,
      type: 'service',
      resource_id: 'seed_marker',
      title: 'seeded',
      is_active: false,
    },
    { onConflict: 'token' }
  );
}

export async function GET(req: NextRequest) {
  try {
    if (!(await getVerifiedLeader(req))) {
      return NextResponse.json({ error: 'Acesso negado à Integração.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const defaultMonth = getDefaultMonth();
    const requestedMonth = searchParams.get('month') || defaultMonth;
    const month = VALID_MONTHS.has(requestedMonth) ? requestedMonth : defaultMonth;

    await ensureNov2026Seeded();

    // Garante que todo visitante ativo da aba Visitantes apareça automaticamente na Integração (sem status marcado)
    const [{ data: existingIntegration }, { data: activeVisitors }] = await Promise.all([
      supabaseAdmin
        .from('shared_links')
        .select('id, token, resource_id, title, created_at')
        .like('token', 'integration_row_%')
        .not('token', 'in', `(${SEED_SENTINEL_TOKEN},${LEGACY_SEED_SENTINEL_TOKEN})`)
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('service_visitors')
        .select('id, full_name, phone, neighborhood, interests, visit_date')
        .or('is_archived.is.null,is_archived.eq.false'),
    ]);

    const syncedVisitorIds = new Set<string>();
    const deletedVisitorIds = new Set<string>();

    for (const rec of existingIntegration || []) {
      if (rec.token?.startsWith('integration_row_deleted_vis_')) {
        deletedVisitorIds.add(rec.token.replace('integration_row_deleted_vis_', ''));
        continue;
      }
      const visTokenMatch = rec.token?.match(/_vis_([a-zA-Z0-9-]+)$/);
      if (visTokenMatch) {
        syncedVisitorIds.add(visTokenMatch[1]);
      }
      try {
        const parsed = rec.title ? JSON.parse(rec.title) : {};
        if (parsed.visitorId) syncedVisitorIds.add(String(parsed.visitorId));
      } catch {
        // ignore malformed json
      }
    }

    let didSyncAny = false;
    if (activeVisitors && activeVisitors.length > 0) {
      const { syncVisitorToIntegrationSheet } = await import('@/lib/integrationSync');
      const { extractVisitorRegionMeta } = await import('@/lib/visitorRegion');

      for (const vis of activeVisitors) {
        if (!vis.id || syncedVisitorIds.has(vis.id) || deletedVisitorIds.has(vis.id)) {
          continue;
        }
        const meta = extractVisitorRegionMeta(vis);
        await syncVisitorToIntegrationSheet(supabaseAdmin, {
          id: vis.id,
          full_name: vis.full_name,
          phone: vis.phone,
          city: meta.city || null,
          neighborhood: vis.neighborhood,
          visit_date: vis.visit_date,
        });
        didSyncAny = true;
      }
    }

    const finalRowsRaw = didSyncAny
      ? (
          await supabaseAdmin
            .from('shared_links')
            .select('id, token, resource_id, title, created_at')
            .like('token', 'integration_row_%')
            .not('token', 'in', `(${SEED_SENTINEL_TOKEN},${LEGACY_SEED_SENTINEL_TOKEN})`)
            .order('created_at', { ascending: true })
        ).data || []
      : existingIntegration || [];

    const countsByMonth: Record<string, number> = {};
    for (const m of INTEGRATION_PERIOD_MONTHS) {
      countsByMonth[m.key] = 0;
    }

    const rows: IntegrationSheetRow[] = [];
    for (const rec of finalRowsRaw) {
      if (rec.token?.startsWith('integration_row_deleted_vis_')) continue;
      const mKey = rec.resource_id || '';
      if (mKey in countsByMonth) {
        countsByMonth[mKey] += 1;
      }
      if (mKey === month) {
        const parsed = parseRow(rec);
        if (parsed) rows.push(parsed);
      }
    }

    rows.sort((a, b) => a.order - b.order);

    return NextResponse.json({ month, rows, countsByMonth });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao carregar planilha';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await getVerifiedLeader(req))) {
      return NextResponse.json({ error: 'Acesso negado à Integração.' }, { status: 403 });
    }
    const body = await req.json();

    // Sincronização automática de visitante recém-cadastrado (sem status marcado)
    if (body.visitorId) {
      const { syncVisitorToIntegrationSheet } = await import('@/lib/integrationSync');
      const synced = await syncVisitorToIntegrationSheet(supabaseAdmin, {
        id: String(body.visitorId),
        full_name: String(body.name || ''),
        phone: body.phone ? String(body.phone) : null,
        city: body.city ? String(body.city) : null,
        neighborhood: body.neighborhood ? String(body.neighborhood) : null,
        visit_date: body.visitDate ? String(body.visitDate) : null,
      });
      return NextResponse.json({ row: synced ? parseRow(synced) : null });
    }

    const defaultMonth = getDefaultMonth();
    const month = VALID_MONTHS.has(body.month) ? String(body.month) : defaultMonth;
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const ministry = String(body.ministry || '-').trim() || '-';
    const status = body.status !== undefined ? normalizeStatus(body.status) : 'enviado';
    const observation = String(body.observation || '').trim();

    if (!name) {
      return NextResponse.json({ error: 'Nome é obrigatório.' }, { status: 400 });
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

    const rowPayload = {
      order: maxOrder + 1,
      name,
      phone,
      ministry,
      status,
      observation,
    };

    const { data: inserted, error } = await supabaseAdmin
      .from('shared_links')
      .insert({
        token: `integration_row_${month}_${crypto.randomBytes(6).toString('hex')}`,
        type: 'service',
        resource_id: month,
        title: JSON.stringify(rowPayload),
        is_active: false,
      })
      .select('id, resource_id, title, created_at')
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: error?.message || 'Erro ao adicionar linha.' }, { status: 500 });
    }

    return NextResponse.json({ row: parseRow(inserted) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao salvar linha';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!(await getVerifiedLeader(req))) {
      return NextResponse.json({ error: 'Acesso negado à Integração.' }, { status: 403 });
    }
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'ID da linha é obrigatório.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('shared_links')
      .select('id, token, resource_id, title, created_at')
      .eq('id', id)
      .like('token', 'integration_row_%')
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Registro não encontrado.' }, { status: 404 });
    }

    const current = parseRow(existing);
    if (!current) {
      return NextResponse.json({ error: 'Registro inválido.' }, { status: 400 });
    }

    const nextMonth = body.month && VALID_MONTHS.has(body.month) ? String(body.month) : current.month;
    const updatedPayload = {
      order: typeof body.order === 'number' ? body.order : current.order,
      name: body.name !== undefined ? String(body.name).trim() || current.name : current.name,
      phone: body.phone !== undefined ? String(body.phone).trim() : current.phone,
      ministry: body.ministry !== undefined ? String(body.ministry).trim() || '-' : current.ministry,
      status: body.status !== undefined ? normalizeStatus(body.status) : current.status,
      observation: body.observation !== undefined ? String(body.observation).trim() : current.observation,
      ...(current.visitorId ? { visitorId: current.visitorId } : {}),
    };

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('shared_links')
      .update({
        resource_id: nextMonth,
        title: JSON.stringify(updatedPayload),
      })
      .eq('id', id)
      .select('id, resource_id, title, created_at')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json({ error: updateErr?.message || 'Erro ao atualizar linha.' }, { status: 500 });
    }

    return NextResponse.json({ row: parseRow(updated) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao atualizar linha';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!(await getVerifiedLeader(req))) {
      return NextResponse.json({ error: 'Acesso negado à Integração.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório.' }, { status: 400 });
    }

    const { data: existing } = await supabaseAdmin
      .from('shared_links')
      .select('id, token, title')
      .eq('id', id)
      .like('token', 'integration_row_%')
      .maybeSingle();

    const { error } = await supabaseAdmin
      .from('shared_links')
      .delete()
      .eq('id', id)
      .like('token', 'integration_row_%');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (existing) {
      let visitorId: string | undefined;
      const visTokenMatch = existing.token?.match(/_vis_([a-zA-Z0-9-]+)$/);
      if (visTokenMatch) visitorId = visTokenMatch[1];
      if (!visitorId && existing.title) {
        try {
          const parsed = JSON.parse(existing.title);
          if (parsed.visitorId) visitorId = String(parsed.visitorId);
        } catch {
          // ignore
        }
      }
      if (visitorId) {
        await supabaseAdmin.from('shared_links').upsert(
          {
            token: `integration_row_deleted_vis_${visitorId}`,
            type: 'service',
            resource_id: 'deleted_marker',
            title: 'deleted',
            is_active: false,
          },
          { onConflict: 'token' }
        );
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao excluir linha';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
