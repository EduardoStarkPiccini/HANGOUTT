import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getVerifiedCaller } from '@/lib/supabase/serverAuth';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YmJqYWxoZnZ3ZGl0aWhobGNmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MjUyMjUyNSwiZXhwIjoyMTA4MDk4NTI1fQ.VgtUw5UJaIJrqlGWmc-3XXE-8ItS1KyvilZwW1vDszg'
);

const TOKEN_PREFIX = 'dashboard_highlight_';

export interface DashboardHighlight {
  id: string;
  monthKey: string;
  title: string;
  description?: string;
  serviceIds: string[];
  created_at: string;
}

function hasFullAccess(role?: string | null): boolean {
  return role === 'lider_base' || role === 'conselho' || role === 'lider_ministerio';
}

function parseHighlight(record: {
  id: string;
  resource_id: string | null;
  title: string | null;
  created_at: string;
}): DashboardHighlight | null {
  try {
    const parsed = record.title ? JSON.parse(record.title) : {};
    const title = String(parsed.title || '').trim();
    const monthKey = String(parsed.monthKey || record.resource_id || '').trim();
    if (!title || !monthKey) return null;
    const serviceIds = Array.isArray(parsed.serviceIds)
      ? parsed.serviceIds.map((s: unknown) => String(s)).filter(Boolean)
      : [];

    return {
      id: record.id,
      monthKey,
      title,
      description: parsed.description ? String(parsed.description) : undefined,
      serviceIds,
      created_at: record.created_at,
    };
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('shared_links')
      .select('id, resource_id, title, created_at')
      .like('token', `${TOKEN_PREFIX}%`)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const highlights = (data || [])
      .map(parseHighlight)
      .filter((item): item is DashboardHighlight => item !== null);

    return NextResponse.json({ highlights });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao carregar destaques';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller || !hasFullAccess(caller.role)) {
      return NextResponse.json({ error: 'Acesso negado para gerenciar destaques.' }, { status: 403 });
    }

    const body = await req.json();
    const title = String(body.title || '').trim();
    const monthKey = String(body.monthKey || '').trim();
    const description = String(body.description || '').trim();
    const serviceIds = Array.isArray(body.serviceIds)
      ? body.serviceIds.map((s: unknown) => String(s)).filter(Boolean)
      : [];

    if (!title) {
      return NextResponse.json({ error: 'Informe o nome da conferência ou evento especial.' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      return NextResponse.json({ error: 'Mês de referência inválido (use AAAA-MM).' }, { status: 400 });
    }

    const payload = {
      monthKey,
      title,
      description: description || undefined,
      serviceIds,
    };

    const { data: inserted, error } = await supabaseAdmin
      .from('shared_links')
      .insert({
        token: `${TOKEN_PREFIX}${monthKey}_${crypto.randomBytes(6).toString('hex')}`,
        type: 'service',
        resource_id: monthKey,
        title: JSON.stringify(payload),
        is_active: false,
        created_by: caller.id,
      })
      .select('id, resource_id, title, created_at')
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: error?.message || 'Erro ao salvar destaque.' }, { status: 500 });
    }

    return NextResponse.json({ highlight: parseHighlight(inserted) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao criar destaque';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller || !hasFullAccess(caller.role)) {
      return NextResponse.json({ error: 'Acesso negado para editar destaques.' }, { status: 403 });
    }

    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'ID do destaque é obrigatório.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('shared_links')
      .select('id, resource_id, title, created_at')
      .eq('id', id)
      .like('token', `${TOKEN_PREFIX}%`)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Destaque não encontrado.' }, { status: 404 });
    }

    const current = parseHighlight(existing);
    if (!current) {
      return NextResponse.json({ error: 'Registro inválido.' }, { status: 400 });
    }

    const nextMonth = body.monthKey && /^\d{4}-\d{2}$/.test(body.monthKey)
      ? String(body.monthKey)
      : current.monthKey;
    const nextTitle = body.title !== undefined ? String(body.title).trim() || current.title : current.title;
    const nextDesc = body.description !== undefined ? String(body.description).trim() || undefined : current.description;
    const nextServiceIds = Array.isArray(body.serviceIds)
      ? body.serviceIds.map((s: unknown) => String(s)).filter(Boolean)
      : current.serviceIds;

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('shared_links')
      .update({
        resource_id: nextMonth,
        title: JSON.stringify({
          monthKey: nextMonth,
          title: nextTitle,
          description: nextDesc,
          serviceIds: nextServiceIds,
        }),
      })
      .eq('id', id)
      .select('id, resource_id, title, created_at')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json({ error: updateErr?.message || 'Erro ao atualizar destaque.' }, { status: 500 });
    }

    return NextResponse.json({ highlight: parseHighlight(updated) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao atualizar destaque';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller || !hasFullAccess(caller.role)) {
      return NextResponse.json({ error: 'Acesso negado para remover destaques.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('shared_links')
      .delete()
      .eq('id', id)
      .like('token', `${TOKEN_PREFIX}%`);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao excluir destaque';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
