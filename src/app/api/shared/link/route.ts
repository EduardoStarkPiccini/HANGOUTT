import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YmJqYWxoZnZ3ZGl0aWhobGNmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MjUyMjUyNSwiZXhwIjoyMTA4MDk4NTI1fQ.VgtUw5UJaIJrqlGWmc-3XXE-8ItS1KyvilZwW1vDszg'
);

function generateSecureToken(prefix = ''): string {
  const randomStr = crypto.randomBytes(6).toString('hex');
  return prefix ? `${prefix}_${randomStr}` : randomStr;
}

// 1. GET: Consultar status de um link compartilhado
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');
    const type = searchParams.get('type');
    const resourceId = searchParams.get('resourceId');

    let query = supabaseAdmin
      .from('shared_links')
      .select('*')
      .not('token', 'like', 'integration_row_%')
      .not('token', 'like', 'igrupo_%')
      .not('token', 'like', 'leadership_%')
      .not('token', 'like', 'ministry_leaders_%')
      .not('token', 'like', 'dashboard_highlight_%');

    if (token) {
      query = query.eq('token', token);
    } else if (type && resourceId) {
      query = query.eq('type', type).eq('resource_id', resourceId);
    } else if (type) {
      query = query.eq('type', type);
    } else {
      return NextResponse.json({ error: 'Parâmetros insuficientes' }, { status: 400 });
    }

    const { data, error } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ link: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// 2. POST: Criar ou Obter Link Compartilhado Ativo
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, resourceId, title, createdBy } = body;

    if (!type) {
      return NextResponse.json({ error: 'Tipo de link é obrigatório' }, { status: 400 });
    }

    // Se já existir link para este recurso, reutiliza se estiver ativo
    let existingQuery = supabaseAdmin
      .from('shared_links')
      .select('*')
      .eq('type', type)
      .not('token', 'like', 'integration_row_%')
      .not('token', 'like', 'igrupo_%')
      .not('token', 'like', 'leadership_%')
      .not('token', 'like', 'ministry_leaders_%')
      .not('token', 'like', 'dashboard_highlight_%');

    if (resourceId) {
      existingQuery = existingQuery.eq('resource_id', resourceId);
    }

    const { data: existing } = await existingQuery.order('created_at', { ascending: false }).limit(1).maybeSingle();

    if (existing && existing.is_active) {
      return NextResponse.json({ success: true, link: existing });
    }

    // Se existia mas estava inativo, ou se não existe, gera um novo token
    const tokenPrefix = type === 'service' ? 'culto' : type === 'visitor_form' ? 'ficha' : 'vol';
    const newToken = generateSecureToken(tokenPrefix);

    const newRecord = {
      token: newToken,
      type,
      resource_id: resourceId || null,
      title: title || (type === 'service' ? 'Dados do Culto' : 'Ficha de Visitantes'),
      is_active: true,
      created_by: createdBy || null,
      created_at: new Date().toISOString()
    };

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('shared_links')
      .insert([newRecord])
      .select()
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, link: inserted });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// 3. PATCH: Revogar ou Reativar Link Compartilhado
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, isActive } = body;

    if (!token || typeof isActive !== 'boolean') {
      return NextResponse.json({ error: 'Token e status ativo/inativo são obrigatórios' }, { status: 400 });
    }

    const updates: any = {
      is_active: isActive,
      revoked_at: isActive ? null : new Date().toISOString()
    };

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('shared_links')
      .update(updates)
      .eq('token', token)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      link: updated,
      message: isActive ? 'Link ativado com sucesso.' : 'Link revogado com sucesso.'
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
