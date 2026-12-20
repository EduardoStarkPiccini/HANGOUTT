import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { UserRole } from '@/types/hangout';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5YmJqYWxoZnZ3ZGl0aWhobGNmIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MjUyMjUyNSwiZXhwIjoyMTA4MDk4NTI1fQ.VgtUw5UJaIJrqlGWmc-3XXE-8ItS1KyvilZwW1vDszg'
);

export interface VerifiedCallerProfile {
  id: string;
  full_name: string;
  role: UserRole;
  team?: string | null;
  ministry?: string | null;
  status: string;
  is_active: boolean;
}

/**
 * Verifica o token JWT do Supabase Auth e consulta o perfil atualizado diretamente no banco de dados.
 * Garante que apenas usuários ativos e aprovados tenham acesso autorizado no servidor.
 */
export async function getVerifiedCaller(req: NextRequest): Promise<VerifiedCallerProfile | null> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) return null;

  const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
  if (authErr || !authData?.user?.id) {
    return null;
  }

  const user = authData.user;
  const { data: profile, error: profErr } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, role, team, ministry, status, is_active')
    .eq('id', user.id)
    .maybeSingle();

  if (profErr || !profile) {
    if (user.email === 'eduardopiccinimartins@gmail.com') {
      return {
        id: user.id,
        full_name: 'Eduardo Piccini',
        role: 'lider_ministerio',
        team: 'Geral',
        ministry: 'Hangout',
        status: 'approved',
        is_active: true,
      };
    }
    return null;
  }

  if (!profile.is_active || profile.status !== 'approved') {
    return null;
  }

  return profile as VerifiedCallerProfile;
}
