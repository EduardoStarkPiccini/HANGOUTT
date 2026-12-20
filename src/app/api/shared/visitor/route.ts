import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizeContactType, mergeVisitorRegionInterests, parseContactTypes } from '@/lib/visitorRegion';
import { syncServiceMetricsFromContacts } from '@/lib/contactServiceSync';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function getLocalBrazilTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

// 1. GET: Checar se o link de captação de contatos está ativo
export async function GET() {
  try {
    const { data: linkRecord } = await supabaseAdmin
      .from('shared_links')
      .select('*')
      .eq('type', 'visitor_form')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const isActive = linkRecord ? linkRecord.is_active : true;

    return NextResponse.json({
      isActive,
      link: linkRecord || null,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// 2. POST: Cadastrar novo contato captado a partir do link compartilhado
export async function POST(req: NextRequest) {
  try {
    const { data: linkRecord } = await supabaseAdmin
      .from('shared_links')
      .select('*')
      .eq('type', 'visitor_form')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (linkRecord && !linkRecord.is_active) {
      return NextResponse.json(
        {
          error: 'O link de captação de contatos foi temporariamente desativado pela liderança.',
          revoked: true,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      fullName,
      phone,
      age,
      city,
      neighborhood,
      visitDate,
      contactType,
      contactTypes,
      contactVolunteerName,
      accompanied,
      serviceId,
    } = body;

    if (!fullName || !fullName.trim()) {
      return NextResponse.json({ error: 'O nome completo do contato é obrigatório.' }, { status: 400 });
    }

    if (!phone || !phone.trim()) {
      return NextResponse.json({ error: 'O telefone do contato é obrigatório.' }, { status: 400 });
    }

    const parsedAge = age !== undefined && age !== null && String(age).trim() !== '' ? Number(age) : null;
    const normalizedTypes = Array.isArray(contactTypes) && contactTypes.length > 0
      ? parseContactTypes(contactTypes)
      : [normalizeContactType(contactType)];
    const normalizedType = normalizedTypes[0];
    const resolvedVisitDate = visitDate || getLocalBrazilTodayIso();

    const interests = mergeVisitorRegionInterests([], {
      city: city?.trim() || null,
      contact_type: normalizedType,
      contact_types: normalizedTypes,
    });

    const payload = {
      full_name: fullName.trim(),
      phone: phone.trim(),
      age: Number.isFinite(parsedAge) ? parsedAge : null,
      neighborhood: neighborhood?.trim() || null,
      interests: interests.length > 0 ? interests : null,
      visit_date: resolvedVisitDate,
      contact_volunteer_name: contactVolunteerName?.trim() || null,
      accompanied: Boolean(accompanied),
      service_id: serviceId || null,
      is_archived: false,
      created_at: new Date().toISOString(),
    };

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('service_visitors')
      .insert([payload])
      .select()
      .single();

    if (insertErr) {
      console.error('Erro ao inserir contato compartilhado:', insertErr);
      return NextResponse.json({ error: 'Falha ao salvar contato no banco de dados.' }, { status: 500 });
    }

    // Atualiza automaticamente os indicadores do culto daquela data
    try {
      await syncServiceMetricsFromContacts(supabaseAdmin, inserted.visit_date, inserted.service_id);
    } catch (syncMetricsErr) {
      console.warn('Aviso ao sincronizar contagem do culto:', syncMetricsErr);
    }

    // Envia o contato recém-cadastrado direto para a planilha da Integração (sem status marcado)
    try {
      const { syncVisitorToIntegrationSheet } = await import('@/lib/integrationSync');
      await syncVisitorToIntegrationSheet(supabaseAdmin, {
        id: inserted.id,
        full_name: inserted.full_name,
        phone: inserted.phone,
        city: city?.trim() || null,
        neighborhood: inserted.neighborhood,
        visit_date: inserted.visit_date,
      });
    } catch (syncErr) {
      console.warn('Aviso ao sincronizar contato com Integração:', syncErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Contato registrado com sucesso!',
      visitorId: inserted.id,
    });
  } catch (err: any) {
    console.error('Erro inesperado na API pública de contatos:', err);
    return NextResponse.json({ error: 'Erro interno do servidor.' }, { status: 500 });
  }
}
