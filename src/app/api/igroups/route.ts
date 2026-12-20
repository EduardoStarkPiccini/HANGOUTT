import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { DEFAULT_IGROUP_CITIES, IGroup } from '@/types/hangout';
import { canAccessIgrupos, getVerifiedLeader } from '@/lib/supabase/serverAuth';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const ITEM_PREFIX = 'igrupo_item_';
const CITY_PREFIX = 'igrupo_city_';

function slugifyCity(city: string): string {
  return city
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseNearby(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : String(value || '').split(/[,;\n]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const t = String(item || '').trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.slice(0, 20);
}

function parseGroupRecord(record: {
  id: string;
  resource_id: string | null;
  title: string | null;
  created_by?: string | null;
  created_at: string;
}): IGroup | null {
  try {
    const parsed = record.title ? JSON.parse(record.title) : {};
    const city = String(parsed.city || record.resource_id || '').trim();
    const leaders = String(parsed.leaders || '').trim();
    const neighborhood = String(parsed.neighborhood || '').trim();
    if (!leaders || !city) return null;

    return {
      id: record.id,
      leaders,
      city,
      neighborhood,
      nearby_neighborhoods: parseNearby(parsed.nearby_neighborhoods),
      meeting_day: parsed.meeting_day ? String(parsed.meeting_day) : undefined,
      meeting_time: parsed.meeting_time ? String(parsed.meeting_time) : undefined,
      phone: parsed.phone ? String(parsed.phone) : undefined,
      notes: parsed.notes ? String(parsed.notes) : undefined,
      created_by: record.created_by || undefined,
      created_at: record.created_at,
      updated_at: parsed.updated_at ? String(parsed.updated_at) : undefined,
    };
  } catch {
    return null;
  }
}

function mergeCities(customCities: string[], groups: IGroup[]): string[] {
  const seen = new Map<string, string>();
  for (const c of DEFAULT_IGROUP_CITIES) {
    seen.set(c.toLowerCase(), c);
  }
  for (const c of customCities) {
    const trimmed = c.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  for (const g of groups) {
    const trimmed = g.city.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  return Array.from(seen.values());
}

export async function GET(req: NextRequest) {
  try {
    // Sem login de liderança (ou link oficial dos iGrupos) só as cidades são devolvidas — sem nomes nem telefones
    const fullAccess = await canAccessIgrupos(req);

    const { data, error } = await supabaseAdmin
      .from('shared_links')
      .select('id, token, resource_id, title, created_by, created_at')
      .like('token', 'igrupo_%')
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const groups: IGroup[] = [];
    const customCities: string[] = [];

    for (const rec of data || []) {
      if (rec.token?.startsWith(CITY_PREFIX)) {
        const cityName = rec.resource_id?.trim();
        if (cityName) customCities.push(cityName);
      } else if (rec.token?.startsWith(ITEM_PREFIX)) {
        const parsed = parseGroupRecord(rec);
        if (parsed) groups.push(parsed);
      }
    }

    const cities = mergeCities(customCities, groups);
    if (!fullAccess) {
      return NextResponse.json({ groups: [], cities });
    }
    return NextResponse.json({ groups, cities });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao carregar iGrupos';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await canAccessIgrupos(req))) {
      return NextResponse.json({ error: 'Acesso negado aos iGrupos.' }, { status: 403 });
    }

    const body = await req.json();

    // Suporte para cadastrar apenas uma nova cidade (aba)
    if (body.action === 'create_city') {
      const cityName = String(body.city || '').trim();
      if (!cityName) {
        return NextResponse.json({ error: 'Informe o nome da cidade.' }, { status: 400 });
      }
      const slug = slugifyCity(cityName);
      if (!slug) {
        return NextResponse.json({ error: 'Nome de cidade inválido.' }, { status: 400 });
      }

      const token = `${CITY_PREFIX}${slug}`;
      const { error } = await supabaseAdmin.from('shared_links').upsert(
        {
          token,
          type: 'service',
          resource_id: cityName,
          title: JSON.stringify({ city: cityName }),
          is_active: false,
          created_by: body.created_by || null,
        },
        { onConflict: 'token' }
      );

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, city: cityName });
    }

    const leaders = String(body.leaders || '').trim();
    const city = String(body.city || '').trim();
    const neighborhood = String(body.neighborhood || '').trim();
    const meetingDay = body.meeting_day ? String(body.meeting_day).trim() : '';
    const meetingTime = body.meeting_time ? String(body.meeting_time).trim() : '';
    const phone = body.phone ? String(body.phone).trim() : '';
    const notes = body.notes ? String(body.notes).trim() : '';

    if (!leaders) {
      return NextResponse.json({ error: 'Informe o nome dos líderes do iGrupo.' }, { status: 400 });
    }
    if (!city) {
      return NextResponse.json({ error: 'Informe a cidade do iGrupo.' }, { status: 400 });
    }
    if (!neighborhood) {
      return NextResponse.json({ error: 'Informe o bairro do iGrupo.' }, { status: 400 });
    }

    const nearby = parseNearby(body.nearby_neighborhoods);
    const payload = {
      leaders,
      city,
      neighborhood,
      nearby_neighborhoods: nearby.length > 0 ? nearby : undefined,
      meeting_day: meetingDay || undefined,
      meeting_time: meetingTime || undefined,
      phone: phone || undefined,
      notes: notes || undefined,
    };

    const token = `${ITEM_PREFIX}${slugifyCity(city) || 'cidade'}_${crypto.randomBytes(6).toString('hex')}`;

    const { data: inserted, error } = await supabaseAdmin
      .from('shared_links')
      .insert({
        token,
        type: 'service',
        resource_id: city,
        title: JSON.stringify(payload),
        is_active: false,
        created_by: body.created_by || null,
      })
      .select('id, resource_id, title, created_by, created_at')
      .single();

    if (error || !inserted) {
      return NextResponse.json({ error: error?.message || 'Erro ao salvar iGrupo.' }, { status: 500 });
    }

    return NextResponse.json({ group: parseGroupRecord(inserted) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao cadastrar iGrupo';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!(await canAccessIgrupos(req))) {
      return NextResponse.json({ error: 'Acesso negado aos iGrupos.' }, { status: 403 });
    }
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'ID do iGrupo é obrigatório.' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('shared_links')
      .select('id, token, resource_id, title, created_by, created_at')
      .eq('id', id)
      .like('token', `${ITEM_PREFIX}%`)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'iGrupo não encontrado.' }, { status: 404 });
    }

    const current = parseGroupRecord(existing);
    if (!current) {
      return NextResponse.json({ error: 'Registro de iGrupo inválido.' }, { status: 400 });
    }

    const leaders = body.leaders !== undefined ? String(body.leaders).trim() : current.leaders;
    const city = body.city !== undefined ? String(body.city).trim() : current.city;
    const neighborhood = body.neighborhood !== undefined ? String(body.neighborhood).trim() : current.neighborhood;

    if (!leaders || !city || !neighborhood) {
      return NextResponse.json({ error: 'Líderes, cidade e bairro são obrigatórios.' }, { status: 400 });
    }

    const nearbyUpdated =
      body.nearby_neighborhoods !== undefined ? parseNearby(body.nearby_neighborhoods) : current.nearby_neighborhoods || [];
    const updatedPayload = {
      leaders,
      city,
      neighborhood,
      nearby_neighborhoods: nearbyUpdated.length > 0 ? nearbyUpdated : undefined,
      meeting_day: body.meeting_day !== undefined ? String(body.meeting_day).trim() || undefined : current.meeting_day,
      meeting_time: body.meeting_time !== undefined ? String(body.meeting_time).trim() || undefined : current.meeting_time,
      phone: body.phone !== undefined ? String(body.phone).trim() || undefined : current.phone,
      notes: body.notes !== undefined ? String(body.notes).trim() || undefined : current.notes,
      updated_at: new Date().toISOString(),
    };

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('shared_links')
      .update({
        resource_id: city,
        title: JSON.stringify(updatedPayload),
      })
      .eq('id', id)
      .select('id, resource_id, title, created_by, created_at')
      .single();

    if (updateErr || !updated) {
      return NextResponse.json({ error: updateErr?.message || 'Erro ao atualizar iGrupo.' }, { status: 500 });
    }

    return NextResponse.json({ group: parseGroupRecord(updated) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao atualizar iGrupo';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!(await getVerifiedLeader(req))) {
      return NextResponse.json({ error: 'Apenas a liderança pode excluir iGrupos ou cidades.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const city = searchParams.get('city');

    if (city) {
      const slug = slugifyCity(city);
      const { error } = await supabaseAdmin
        .from('shared_links')
        .delete()
        .eq('token', `${CITY_PREFIX}${slug}`);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('shared_links')
      .delete()
      .eq('id', id)
      .like('token', `${ITEM_PREFIX}%`);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno ao excluir iGrupo';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
