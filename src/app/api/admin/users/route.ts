import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getVerifiedCaller } from '@/lib/supabase/serverAuth';
import { parseMinistryList } from '@/lib/ministryUtils';
import { UserRole } from '@/types/hangout';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YmJqYWxoZnZ3ZGl0aWhobGNmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MjUyMjUyNSwiZXhwIjoyMTA4MDk4NTI1fQ.VgtUw5UJaIJrqlGWmc-3XXE-8ItS1KyvilZwW1vDszg'
);

const ALLOWED_ROLES: UserRole[] = [
  'lider_base',
  'conselho',
  'lider_ministerio',
  'lider_time',
  'volunteer',
];

function hasFullAdminAccess(role?: string | null): boolean {
  return role === 'lider_base' || role === 'conselho' || role === 'lider_ministerio';
}

function generateInternalEmail(fullName: string): string {
  const clean = fullName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  return `${clean || 'membro'}@hangout.local`;
}

function sanitizeProfile(row: any) {
  if (!row) return row;
  const { email: _omitted, ...rest } = row;
  return rest;
}

// GET: Listar todos os usuários para o Painel de Liderança (sem expor e-mail)
export async function GET(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
    }
    if (!hasFullAdminAccess(caller.role)) {
      return NextResponse.json(
        { error: 'Acesso negado: você não possui permissão para gerenciar usuários.' },
        { status: 403 }
      );
    }

    const { data: users, error } = await supabaseAdmin
      .from('profiles')
      .select(
        'id, full_name, phone, role, team, ministry, status, is_active, avatar_url, deleted_at, deleted_by, deleted_by_name, created_at, updated_at'
      )
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ users: (users || []).map(sanitizeProfile) });
  } catch (err: any) {
    console.error('Erro ao listar usuários:', err);
    return NextResponse.json({ error: err.message || 'Erro inesperado.' }, { status: 500 });
  }
}

// POST: Cadastro administrativo de usuário no Painel de Liderança (somente Nome, Senha e Nível de acesso)
export async function POST(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
    }
    if (!hasFullAdminAccess(caller.role)) {
      return NextResponse.json(
        { error: 'Acesso negado: você não possui permissão para cadastrar usuários.' },
        { status: 403 }
      );
    }

    const { fullName, password, role, team, ministry } = await req.json();
    const trimmedName = String(fullName || '').trim();
    const chosenRole = role as UserRole;

    if (!trimmedName || !password) {
      return NextResponse.json({ error: 'Nome e senha são obrigatórios.' }, { status: 400 });
    }

    if (!ALLOWED_ROLES.includes(chosenRole)) {
      return NextResponse.json({ error: 'Nível de acesso inválido.' }, { status: 400 });
    }

    const { data: existingByName } = await supabaseAdmin
      .from('profiles')
      .select('id, status')
      .ilike('full_name', trimmedName)
      .neq('status', 'deleted')
      .limit(1);

    if (existingByName && existingByName.length > 0) {
      return NextResponse.json(
        { error: `Já existe um usuário cadastrado com o nome "${trimmedName}".` },
        { status: 400 }
      );
    }

    const internalEmail = generateInternalEmail(trimmedName);
    const chosenTeam =
      chosenRole === 'lider_base'
        ? 'Liderança Base'
        : chosenRole === 'conselho'
        ? 'Conselho'
        : chosenRole === 'lider_ministerio'
        ? 'Geral'
        : team || 'Time 1';

    const ministryList =
      chosenRole === 'lider_ministerio' || chosenRole === 'volunteer'
        ? parseMinistryList(ministry || 'Hangout')
        : [];
    const chosenMinistry =
      chosenRole === 'lider_ministerio' || chosenRole === 'volunteer'
        ? ministryList.length > 0
          ? ministryList.join(', ')
          : 'Hangout'
        : null;

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: internalEmail,
      password: String(password),
      email_confirm: true,
      user_metadata: {
        full_name: trimmedName,
        role: chosenRole,
        team: chosenTeam,
        ministry: chosenMinistry,
        status: 'approved',
      },
    });

    if (authError || !authData?.user?.id) {
      const msg = authError?.message?.toLowerCase().includes('already')
        ? 'Já existe um usuário com este nome no sistema.'
        : authError?.message || 'Erro ao criar credenciais do usuário.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const userId = authData.user.id;
    const nowIso = new Date().toISOString();

    const { data: createdProfile, error: profError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: userId,
        full_name: trimmedName,
        email: internalEmail,
        role: chosenRole,
        team: chosenTeam,
        ministry: chosenMinistry,
        status: 'approved',
        is_active: true,
        updated_at: nowIso,
      })
      .select(
        'id, full_name, phone, role, team, ministry, status, is_active, avatar_url, created_at, updated_at'
      )
      .single();

    if (profError) {
      return NextResponse.json({ error: profError.message }, { status: 500 });
    }

    if (chosenRole === 'volunteer') {
      const { data: existingVol } = await supabaseAdmin
        .from('volunteers')
        .select('id')
        .ilike('full_name', trimmedName)
        .limit(1);

      if (!existingVol || existingVol.length === 0) {
        await supabaseAdmin.from('volunteers').insert([
          {
            full_name: trimmedName,
            team: chosenTeam,
            ministry: chosenMinistry || 'Hangout',
            ministries: ministryList.length > 0 ? ministryList : ['Hangout'],
            profile_id: userId,
            status: 'active',
          },
        ]);
      }
    }

    return NextResponse.json({
      success: true,
      user: sanitizeProfile(createdProfile),
      message: `Usuário ${trimmedName} cadastrado e aprovado com sucesso!`,
    });
  } catch (err: any) {
    console.error('Erro ao cadastrar usuário via painel:', err);
    return NextResponse.json({ error: err.message || 'Erro inesperado.' }, { status: 500 });
  }
}

// DELETE: Exclusão com revogação de acesso e preservação de histórico
export async function DELETE(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
    }
    if (!hasFullAdminAccess(caller.role)) {
      return NextResponse.json(
        { error: 'Acesso negado: você não possui permissão para excluir membros.' },
        { status: 403 }
      );
    }

    const { profileId } = await req.json();
    if (!profileId) {
      return NextResponse.json({ error: 'ID de perfil é obrigatório.' }, { status: 400 });
    }

    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, role, is_active, status')
      .eq('id', profileId)
      .single();

    if (!targetProfile) {
      return NextResponse.json({ error: 'Perfil não encontrado.' }, { status: 404 });
    }

    if (targetProfile.role === 'lider_base') {
      const { data: baseLeaders } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('role', 'lider_base')
        .neq('status', 'deleted')
        .eq('is_active', true);

      if ((baseLeaders?.length || 0) <= 1) {
        return NextResponse.json(
          {
            error:
              'Operação bloqueada: não é permitido excluir o único usuário Pastores ativo do sistema. Promova outro usuário para Pastores antes.',
          },
          { status: 400 }
        );
      }

      if (profileId === caller.id) {
        return NextResponse.json(
          {
            error:
              'Por segurança, você não pode excluir sua própria conta de Pastores. Peça a outro usuário Pastores para gerenciar seu acesso.',
          },
          { status: 400 }
        );
      }
    }

    const nowIso = new Date().toISOString();

    const { error: profileErr } = await supabaseAdmin
      .from('profiles')
      .update({
        is_active: false,
        status: 'deleted',
        deleted_at: nowIso,
        deleted_by: caller.id,
        deleted_by_name: caller.full_name,
        updated_at: nowIso,
      })
      .eq('id', profileId);

    if (profileErr) {
      return NextResponse.json({ error: profileErr.message }, { status: 500 });
    }

    await supabaseAdmin
      .from('volunteers')
      .update({
        status: 'inactive',
        updated_at: nowIso,
      })
      .or(`profile_id.eq.${profileId},full_name.eq."${targetProfile.full_name}"`);

    try {
      await supabaseAdmin.auth.admin.deleteUser(profileId);
    } catch (authDelErr) {
      console.warn('Nota ao excluir do auth:', authDelErr);
    }

    return NextResponse.json({
      success: true,
      message: `Usuário ${targetProfile.full_name} excluído do sistema com sucesso. Histórico preservado.`,
    });
  } catch (err: any) {
    console.error('Erro ao excluir usuário:', err);
    return NextResponse.json({ error: err.message || 'Erro inesperado ao excluir usuário.' }, { status: 500 });
  }
}

// PATCH: Aprovação, Desativação, Reativação, Alteração de Nível de Acesso, Time e Ministério
export async function PATCH(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
    }
    if (!hasFullAdminAccess(caller.role)) {
      return NextResponse.json(
        { error: 'Acesso negado: você não possui permissão para gerenciar membros.' },
        { status: 403 }
      );
    }

    const { profileId, updates } = await req.json();

    if (!profileId || !updates) {
      return NextResponse.json({ error: 'Parâmetros incompletos.' }, { status: 400 });
    }

    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, team, ministry, role, status, is_active')
      .eq('id', profileId)
      .single();

    if (!targetProfile) {
      return NextResponse.json({ error: 'Perfil não encontrado.' }, { status: 404 });
    }

    if (updates.role !== undefined && !ALLOWED_ROLES.includes(updates.role)) {
      return NextResponse.json({ error: 'Nível de acesso inválido.' }, { status: 400 });
    }

    const isDemotingBase =
      targetProfile.role === 'lider_base' && updates.role !== undefined && updates.role !== 'lider_base';
    const isDeactivatingBase =
      targetProfile.role === 'lider_base' &&
      (updates.status === 'inactive' || updates.is_active === false || updates.action === 'deactivate');

    if (isDemotingBase || isDeactivatingBase) {
      const { data: baseLeaders } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('role', 'lider_base')
        .neq('status', 'deleted')
        .eq('is_active', true);

      if ((baseLeaders?.length || 0) <= 1) {
        return NextResponse.json(
          {
            error:
              'Operação bloqueada: não é possível remover ou desativar o único usuário Pastores ativo do sistema.',
          },
          { status: 400 }
        );
      }
    }

    const payload: any = {
      updated_at: new Date().toISOString(),
    };

    if (updates.role !== undefined) {
      payload.role = updates.role;
      // Ajusta team/ministry padrão conforme novo papel se não informados explicitamente
      if (updates.role === 'lider_base') {
        payload.team = updates.team ?? 'Liderança Base';
        payload.ministry = null;
      } else if (updates.role === 'conselho') {
        payload.team = updates.team ?? 'Conselho';
        payload.ministry = null;
      } else if (updates.role === 'lider_ministerio') {
        payload.team = updates.team ?? 'Geral';
        const parsedMins = parseMinistryList(updates.ministry ?? targetProfile.ministry ?? 'Hangout');
        payload.ministry = parsedMins.length > 0 ? parsedMins.join(', ') : 'Hangout';
      } else if (updates.role === 'lider_time') {
        payload.team =
          updates.team ??
          (targetProfile.team && targetProfile.team.startsWith('Time ') ? targetProfile.team : 'Time 1');
        payload.ministry = null;
      } else if (updates.role === 'volunteer') {
        payload.team =
          updates.team ??
          (targetProfile.team && targetProfile.team.startsWith('Time ') ? targetProfile.team : 'Time 1');
        const parsedMins = parseMinistryList(updates.ministry ?? targetProfile.ministry ?? 'Hangout');
        payload.ministry = parsedMins.length > 0 ? parsedMins.join(', ') : 'Hangout';
      }
    } else {
      if (updates.team !== undefined) payload.team = updates.team;
      if (updates.ministry !== undefined) payload.ministry = updates.ministry;
    }

    if (updates.action === 'deactivate' || updates.status === 'inactive') {
      payload.status = 'inactive';
      payload.is_active = false;
    } else if (updates.action === 'reactivate') {
      payload.status = 'approved';
      payload.is_active = true;
    } else if (updates.status !== undefined) {
      payload.status = updates.status;
      if (updates.status === 'approved') {
        payload.is_active = true;
      }
    }

    if (updates.is_active !== undefined && payload.is_active === undefined) {
      payload.is_active = updates.is_active;
    }

    const { data: updatedProfile, error: updateErr } = await supabaseAdmin
      .from('profiles')
      .update(payload)
      .eq('id', profileId)
      .select(
        'id, full_name, phone, role, team, ministry, status, is_active, avatar_url, deleted_at, deleted_by, deleted_by_name, created_at, updated_at'
      )
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    try {
      await supabaseAdmin.auth.admin.updateUserById(profileId, {
        user_metadata: {
          status: payload.status || updatedProfile.status,
          role: updatedProfile.role,
          team: updatedProfile.team,
          ministry: updatedProfile.ministry,
          full_name: updatedProfile.full_name,
        },
      });
    } catch (authSyncErr) {
      console.warn('Aviso: Não foi possível sincronizar metadata no auth:', authSyncErr);
    }

    if (updatedProfile.role === 'volunteer') {
      const volPayload: any = {
        updated_at: new Date().toISOString(),
      };
      if (updatedProfile.team) volPayload.team = updatedProfile.team;
      if (updatedProfile.ministry) {
        volPayload.ministry = updatedProfile.ministry;
        volPayload.ministries = parseMinistryList(updatedProfile.ministry);
      }
      if (payload.is_active !== undefined) {
        volPayload.status = payload.is_active ? 'active' : 'inactive';
      }

      const { data: existingVol } = await supabaseAdmin
        .from('volunteers')
        .select('id')
        .or(`profile_id.eq.${profileId},full_name.eq."${targetProfile.full_name}"`)
        .limit(1);

      if (existingVol && existingVol.length > 0) {
        await supabaseAdmin.from('volunteers').update(volPayload).eq('id', existingVol[0].id);
      } else if (updatedProfile.status === 'approved') {
        const mins = parseMinistryList(updatedProfile.ministry || 'Hangout');
        await supabaseAdmin.from('volunteers').insert([
          {
            full_name: targetProfile.full_name,
            team: updatedProfile.team || 'Time 1',
            ministry: mins[0] || 'Hangout',
            ministries: mins.length > 0 ? mins : ['Hangout'],
            profile_id: profileId,
            status: 'active',
          },
        ]);
      }
    }

    return NextResponse.json({
      success: true,
      profile: sanitizeProfile(updatedProfile),
      message: `Acesso de ${targetProfile.full_name} atualizado com sucesso.`,
    });
  } catch (err: any) {
    console.error('Erro ao atualizar membro:', err);
    return NextResponse.json({ error: err.message || 'Erro inesperado.' }, { status: 500 });
  }
}
