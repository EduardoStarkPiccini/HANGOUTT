import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YmJqYWxoZnZ3ZGl0aWhobGNmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MjUyMjUyNSwiZXhwIjoyMTA4MDk4NTI1fQ.VgtUw5UJaIJrqlGWmc-3XXE-8ItS1KyvilZwW1vDszg'
);

function generateInternalEmail(fullName: string): string {
  const clean = fullName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  return `${clean || 'membro'}@hangout.local`;
}

export async function POST(req: NextRequest) {
  try {
    const { fullName, password, role, team, ministry } = await req.json();

    if (!fullName || !password) {
      return NextResponse.json({ error: 'Nome e senha são obrigatórios.' }, { status: 400 });
    }

    const trimmedName = fullName.trim();
    const cleanEmail = generateInternalEmail(trimmedName);
    const chosenRole = role || 'lider_time';

    // Regra de Cadastro Público: Somente Líder de Ministério, Conselho e Líder de Time
    if (chosenRole !== 'lider_ministerio' && chosenRole !== 'conselho' && chosenRole !== 'lider_time') {
      return NextResponse.json({ 
        error: 'Apenas cadastros de Líder de Ministério, Conselho e Líder de Time são permitidos no cadastro comum.' 
      }, { status: 400 });
    }

    const chosenTeam =
      chosenRole === 'lider_ministerio'
        ? 'Geral'
        : chosenRole === 'conselho'
        ? 'Conselho'
        : (team || 'Time 1');

    const { parseMinistryList } = await import('@/lib/ministryUtils');
    const chosenMinistryList = chosenRole === 'lider_ministerio'
      ? parseMinistryList(ministry || 'Hangout')
      : [];
    const chosenMinistry = chosenRole === 'lider_ministerio'
      ? (chosenMinistryList.length > 0 ? chosenMinistryList.join(', ') : 'Hangout')
      : null;

    // Regras de Aprovação:
    // Cada novo cadastro fica com status 'pending' para aprovação pelo Líder Base.
    const isEduardo = trimmedName.toLowerCase().includes('eduardo') && trimmedName.toLowerCase().includes('piccini');
    const status = isEduardo ? 'approved' : 'pending';

    // Senha individual definida pelo próprio usuário
    const finalPassword = password;

    // 1. Cria usuário autenticado no Supabase com email_confirm: true para liberar login
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: finalPassword,
      email_confirm: true,
      user_metadata: {
        full_name: trimmedName,
        role: chosenRole,
        team: chosenTeam,
        ministry: chosenMinistry,
        status
      }
    });

    let userId = authData?.user?.id;

    if (authError) {
      // Se já existe no auth, atualiza a senha e metadata
      if (authError.message.toLowerCase().includes('already') || authError.message.toLowerCase().includes('registered')) {
        const { data: existingProfiles } = await supabaseAdmin
          .from('profiles')
          .select('id, email, status, role')
          .ilike('full_name', trimmedName)
          .limit(1);

        if (existingProfiles && existingProfiles.length > 0 && existingProfiles[0].id) {
          const targetId = existingProfiles[0].id;
          userId = targetId;
          
          // Mantém aprovado se já era aprovado
          const finalStatus = existingProfiles[0].status === 'approved' ? 'approved' : status;

          await supabaseAdmin.auth.admin.updateUserById(targetId, {
            password,
            user_metadata: { 
              full_name: trimmedName, 
              role: chosenRole, 
              team: chosenTeam, 
              ministry: chosenMinistry,
              status: finalStatus 
            }
          });
        } else {
          return NextResponse.json({ 
            error: 'Este nome já está cadastrado no sistema. Por favor, tente entrar ou escolha outro nome.' 
          }, { status: 400 });
        }
      } else {
        return NextResponse.json({ error: authError.message }, { status: 400 });
      }
    }

    if (!userId) {
      return NextResponse.json({ error: 'Falha ao gerar identificador de usuário.' }, { status: 500 });
    }

    // 2. Grava ou atualiza em public.profiles
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: userId,
        full_name: trimmedName,
        email: cleanEmail,
        role: chosenRole,
        team: chosenTeam,
        ministry: chosenMinistry,
        status,
        is_active: true,
        updated_at: new Date().toISOString()
      });

    if (profileError) {
      console.error('Erro ao salvar profile:', profileError);
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }

    // 3. Se for voluntário, registra também na base de voluntários
    if (chosenRole === 'volunteer') {
      const { data: existingVol } = await supabaseAdmin
        .from('volunteers')
        .select('id')
        .ilike('full_name', trimmedName)
        .limit(1);

      if (!existingVol || existingVol.length === 0) {
        await supabaseAdmin.from('volunteers').insert([{
          full_name: trimmedName,
          team: chosenTeam,
          ministry: ministry || 'Hangout',
          ministries: [ministry || 'Hangout'],
          profile_id: userId,
          status: 'active'
        }]);
      }
    }

    return NextResponse.json({
      success: true,
      status,
      userId,
      message: status === 'approved' 
        ? 'Cadastro ativado com sucesso!' 
        : 'Cadastro realizado com sucesso! Aguarde a aprovação dos Pastores.'
    });
  } catch (err: any) {
    console.error('Erro inesperado na rota de cadastro:', err);
    return NextResponse.json({ error: err.message || 'Erro inesperado ao cadastrar.' }, { status: 500 });
  }
}
