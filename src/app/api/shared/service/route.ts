import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const token = searchParams.get('token');

    if (!id && !token) {
      return NextResponse.json({ error: 'Identificador ou token do culto não informado' }, { status: 400 });
    }

    // 1. Validação de segurança no backend: Checa se há link ativo para este culto
    let linkQuery = supabaseAdmin
      .from('shared_links')
      .select('*')
      .eq('type', 'service');

    if (token) {
      linkQuery = linkQuery.eq('token', token);
    } else if (id) {
      linkQuery = linkQuery.eq('resource_id', id);
    }

    const { data: linkRecord, error: linkErr } = await linkQuery
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (linkErr) {
      return NextResponse.json({ error: linkErr.message }, { status: 500 });
    }

    // Se o link foi revogado explicitamente
    if (linkRecord && !linkRecord.is_active) {
      return NextResponse.json({ 
        error: 'Este link de culto foi revogado ou desativado pela liderança do Hangout.', 
        revoked: true 
      }, { status: 403 });
    }

    // Identifica o ID do culto a buscar
    const targetServiceId = id || linkRecord?.resource_id;

    if (!targetServiceId) {
      return NextResponse.json({ error: 'Culto não localizado.' }, { status: 404 });
    }

    // 2. Busca estritamente os dados deste culto
    const { data: service, error: serviceErr } = await supabaseAdmin
      .from('services')
      .select(`
        id,
        service_date,
        service_name,
        service_time,
        total_attendance,
        total_visitors,
        decisions_jesus,
        reconciliations,
        baptism_decisions,
        volunteers_served_count,
        ministry_breakdown,
        serving_team,
        notes,
        status,
        created_at
      `)
      .eq('id', targetServiceId)
      .single();

    if (serviceErr || !service) {
      return NextResponse.json({ error: 'Culto não encontrado.' }, { status: 404 });
    }

    return NextResponse.json({
      service,
      link: linkRecord || null
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Erro inesperado' }, { status: 500 });
  }
}
