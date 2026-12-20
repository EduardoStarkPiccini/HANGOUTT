import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { getVerifiedCaller } from '@/lib/supabase/serverAuth';

/**
 * Ministérios extras usados só na Base de Voluntários.
 * Não entram em Dados de Cultos nem nas métricas — servem apenas para organizar voluntários.
 * Guardados em shared_links (mesmo padrão dos destaques do dashboard), sem precisar mudar o banco.
 */
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const TOKEN_PREFIX = 'volunteer_ministry_';

export interface ExtraMinistry {
  id: string;
  name: string;
  description?: string;
  color: string;
  created_at: string;
}

function canManage(role?: string | null): boolean {
  return role === 'lider_base' || role === 'conselho' || role === 'lider_ministerio';
}

function parseRecord(record: { id: string; title: string | null; created_at: string }): ExtraMinistry | null {
  try {
    const parsed = record.title ? JSON.parse(record.title) : {};
    const name = String(parsed.name || '').trim();
    if (!name) return null;
    return {
      id: record.id,
      name,
      description: parsed.description ? String(parsed.description) : undefined,
      color: /^#[0-9a-fA-F]{6}$/.test(parsed.color || '') ? parsed.color : '#64748B',
      created_at: record.created_at,
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('shared_links')
    .select('id, title, created_at')
    .like('token', `${TOKEN_PREFIX}%`)
    .order('created_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ministries = (data || []).map(parseRecord).filter((m): m is ExtraMinistry => m !== null);
  return NextResponse.json({ ministries });
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller || !canManage(caller.role)) {
      return NextResponse.json({ error: 'Apenas a liderança pode adicionar ministérios.' }, { status: 403 });
    }

    const body = await req.json();
    const name = String(body.name || '').trim().slice(0, 60);
    const description = String(body.description || '').trim().slice(0, 200);
    const color = /^#[0-9a-fA-F]{6}$/.test(body.color || '') ? body.color : '#64748B';
    if (!name) return NextResponse.json({ error: 'Informe o nome do ministério.' }, { status: 400 });

    const { data: existing } = await supabaseAdmin
      .from('shared_links')
      .select('id, title, created_at')
      .like('token', `${TOKEN_PREFIX}%`);
    const already = (existing || [])
      .map(parseRecord)
      .some((m) => m && m.name.toLowerCase() === name.toLowerCase());
    if (already) {
      return NextResponse.json({ error: `O ministério "${name}" já existe.` }, { status: 409 });
    }

    const { data: inserted, error } = await supabaseAdmin
      .from('shared_links')
      .insert({
        token: `${TOKEN_PREFIX}${crypto.randomBytes(8).toString('hex')}`,
        type: 'service',
        resource_id: 'volunteer_ministry',
        title: JSON.stringify({ name, description: description || undefined, color }),
        is_active: false,
        created_by: caller.id,
      })
      .select('id, title, created_at')
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: error?.message || 'Erro ao salvar ministério.' }, { status: 500 });
    }
    return NextResponse.json({ ministry: parseRecord(inserted) });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao salvar ministério.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller || !canManage(caller.role)) {
      return NextResponse.json({ error: 'Apenas a liderança pode remover ministérios.' }, { status: 403 });
    }
    const id = req.nextUrl.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID do ministério não informado.' }, { status: 400 });

    const { error } = await supabaseAdmin
      .from('shared_links')
      .delete()
      .eq('id', id)
      .like('token', `${TOKEN_PREFIX}%`);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao remover ministério.' }, { status: 500 });
  }
}
