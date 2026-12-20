import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizePersonName, parseMinistryList } from '@/lib/ministryUtils';

/**
 * Link dos líderes de ministério (/voluntarios-lideres): cadastrar, editar e tirar voluntários
 * de cada ministério sem precisar de login. Usa a mesma tabela da aba Voluntários.
 */
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

type Row = {
  id: string;
  full_name: string;
  phone: string | null;
  ministry: string | null;
  ministries: string[] | null;
  status: string | null;
  created_at: string;
};

function ministriesOf(row: Row): string[] {
  return parseMinistryList([...(Array.isArray(row.ministries) ? row.ministries : []), ...(row.ministry ? [row.ministry] : [])]);
}

/** Nome para comparar: sem acento, sem maiúsculas e sem apelido entre parênteses ("Maria Luiza (Malu)" = "Maria Luiza") */
function matchKey(name: string): string {
  return normalizePersonName(String(name || '').replace(/\([^)]*\)/g, ' '));
}

function cleanPhone(value: unknown): string | null {
  const t = String(value ?? '').trim().slice(0, 30);
  return t || null;
}

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from('volunteers')
    .select('id, full_name, phone, ministry, ministries, status, created_at')
    .order('full_name');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const volunteers = ((data || []) as Row[]).map((r) => ({
    id: r.id,
    full_name: r.full_name,
    phone: r.phone,
    ministries: ministriesOf(r),
    status: r.status || 'active',
  }));
  return NextResponse.json({ volunteers });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fullName = String(body.full_name || '').trim().slice(0, 120);
    const ministries = parseMinistryList(Array.isArray(body.ministries) ? body.ministries : []).slice(0, 20);
    if (!fullName) return NextResponse.json({ error: 'Informe o nome do voluntário.' }, { status: 400 });
    if (ministries.length === 0) return NextResponse.json({ error: 'Escolha pelo menos um ministério.' }, { status: 400 });

    // Se a pessoa já existe, só soma o(s) ministério(s) ao cadastro dela
    const { data: rows } = await supabaseAdmin.from('volunteers').select('id, full_name, phone, ministry, ministries, status, created_at');
    const target = matchKey(fullName);
    const existing = ((rows || []) as Row[]).find((r) => matchKey(r.full_name) === target);

    if (existing) {
      const merged = parseMinistryList([...ministriesOf(existing), ...ministries]);
      const { error } = await supabaseAdmin
        .from('volunteers')
        .update({
          ministry: merged[0],
          ministries: merged,
          phone: existing.phone || cleanPhone(body.phone),
          status: 'active',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ merged: true, name: existing.full_name });
    }

    const { error } = await supabaseAdmin.from('volunteers').insert([
      {
        full_name: fullName,
        phone: cleanPhone(body.phone),
        email: null,
        team: null,
        ministry: ministries[0],
        ministries,
        status: 'active',
        notes: null,
      },
    ]);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ merged: false });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao cadastrar voluntário.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body.id || '');
    if (!id) return NextResponse.json({ error: 'Voluntário não informado.' }, { status: 400 });

    const { data: current } = await supabaseAdmin
      .from('volunteers')
      .select('id, full_name, phone, ministry, ministries, status, created_at')
      .eq('id', id)
      .maybeSingle();
    if (!current) return NextResponse.json({ error: 'Voluntário não encontrado.' }, { status: 404 });
    const row = current as Row;

    // Tirar a pessoa de um ministério (se não sobrar nenhum, o cadastro é removido)
    if (body.removeMinistry) {
      const remaining = ministriesOf(row).filter((m) => m.toLowerCase() !== String(body.removeMinistry).toLowerCase());
      if (remaining.length === 0) {
        await supabaseAdmin.from('volunteer_ministries').delete().eq('volunteer_id', id);
        const { error } = await supabaseAdmin.from('volunteers').delete().eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ removed: true });
      }
      const { error } = await supabaseAdmin
        .from('volunteers')
        .update({ ministry: remaining[0], ministries: remaining, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ removed: false });
    }

    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.full_name !== undefined) {
      const name = String(body.full_name || '').trim().slice(0, 120);
      if (!name) return NextResponse.json({ error: 'Informe o nome do voluntário.' }, { status: 400 });
      const { data: rows } = await supabaseAdmin.from('volunteers').select('id, full_name');
      const dup = (rows || []).find(
        (r: { id: string; full_name: string }) => r.id !== id && normalizePersonName(r.full_name) === normalizePersonName(name)
      );
      if (dup) return NextResponse.json({ error: `Já existe outro voluntário chamado "${dup.full_name}".` }, { status: 409 });
      payload.full_name = name;
    }
    if (body.phone !== undefined) payload.phone = cleanPhone(body.phone);
    if (Array.isArray(body.ministries)) {
      const list = parseMinistryList(body.ministries).slice(0, 20);
      if (list.length === 0) return NextResponse.json({ error: 'Escolha pelo menos um ministério.' }, { status: 400 });
      payload.ministry = list[0];
      payload.ministries = list;
    }
    const { error } = await supabaseAdmin.from('volunteers').update(payload).eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Erro ao salvar voluntário.' }, { status: 500 });
  }
}
