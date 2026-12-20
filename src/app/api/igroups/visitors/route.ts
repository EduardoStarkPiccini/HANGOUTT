import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { extractVisitorRegionMeta, mergeVisitorRegionInterests } from '@/lib/visitorRegion';
import { DEFAULT_IGROUP_CITIES, ServiceVisitor } from '@/types/hangout';
import { getVerifiedCaller } from '@/lib/supabase/serverAuth';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YmJqYWxoZnZ3ZGl0aWhobGNmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MjUyMjUyNSwiZXhwIjoyMTA4MDk4NTI1fQ.VgtUw5UJaIJrqlGWmc-3XXE-8ItS1KyvilZwW1vDszg'
);

function hydrateVisitor(row: any, knownCities: string[]): ServiceVisitor {
  const meta = extractVisitorRegionMeta(row, knownCities);
  return {
    ...row,
    city: meta.city,
    igrupo_contacted: meta.igrupo_contacted,
    igrupo_contacted_at: meta.igrupo_contacted_at,
    igrupo_contacted_by: meta.igrupo_contacted_by,
    igrupo_contacted_group_id: meta.igrupo_contacted_group_id,
    contacted_by_integration: Boolean(row.contacted_by_integration) || meta.igrupo_contacted,
    participated_igrupo: Boolean(row.participated_igrupo),
    participated_outblend: Boolean(row.participated_outblend),
    is_archived: Boolean(row.is_archived),
  } as ServiceVisitor;
}

export async function GET(req: NextRequest) {
  try {
    if (req.headers.get('authorization')) {
      const caller = await getVerifiedCaller(req);
      if (caller?.role === 'lider_time' || caller?.role === 'volunteer') {
        return NextResponse.json({ error: 'Acesso negado aos iGrupos para este perfil.' }, { status: 403 });
      }
    }

    const [{ data: visitorsData, error: visErr }, { data: igroupLinks }] = await Promise.all([
      supabaseAdmin
        .from('service_visitors')
        .select('*')
        .or('is_archived.is.null,is_archived.eq.false')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('shared_links')
        .select('resource_id')
        .like('token', 'igrupo_%'),
    ]);

    if (visErr) {
      return NextResponse.json({ error: visErr.message }, { status: 500 });
    }

    const citySet = new Set<string>([...DEFAULT_IGROUP_CITIES]);
    for (const link of igroupLinks || []) {
      const c = link.resource_id?.trim();
      if (c) citySet.add(c);
    }
    const knownCities = Array.from(citySet);

    const visitors = (visitorsData || []).map((row) => hydrateVisitor(row, knownCities));
    return NextResponse.json({ visitors });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao carregar visitantes para iGrupos';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (req.headers.get('authorization')) {
      const caller = await getVerifiedCaller(req);
      if (!caller || caller.role === 'lider_time' || caller.role === 'volunteer') {
        return NextResponse.json({ error: 'Acesso negado aos iGrupos para este perfil.' }, { status: 403 });
      }
    }

    const body = await req.json();
    const visitorId = String(body.visitorId || '').trim();
    const contacted = Boolean(body.contacted);
    const contactedBy = body.contactedBy ? String(body.contactedBy).trim() : undefined;
    const groupId = body.groupId ? String(body.groupId).trim() : undefined;

    if (!visitorId) {
      return NextResponse.json({ error: 'ID do visitante é obrigatório.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('service_visitors')
      .select('*')
      .eq('id', visitorId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Visitante não encontrado.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const updatedInterests = mergeVisitorRegionInterests(existing.interests, {
      igrupo_contacted: contacted,
      igrupo_contacted_at: contacted ? nowIso : null,
      igrupo_contacted_by: contacted ? contactedBy || null : null,
      igrupo_contacted_group_id: contacted ? groupId || null : null,
    });

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('service_visitors')
      .update({
        contacted_by_integration: contacted,
        interests: updatedInterests,
      })
      .eq('id', visitorId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json({ error: updateErr?.message || 'Erro ao confirmar contato.' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      visitor: hydrateVisitor(updated, [...DEFAULT_IGROUP_CITIES]),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao atualizar status de contato';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
