import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { UserRole } from '@/types/hangout';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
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

// ==========================================
// Regras de acesso compartilhadas pelas rotas
// ==========================================

const LEADER_ROLES = new Set(['lider_base', 'conselho', 'lider_ministerio']);

/** Pastores, Conselho e Líderes de Ministério logados e aprovados */
export async function getVerifiedLeader(req: NextRequest): Promise<VerifiedCallerProfile | null> {
  const caller = await getVerifiedCaller(req);
  if (!caller || !LEADER_ROLES.has(String(caller.role))) return null;
  return caller;
}

/** Chave secreta do link público dos iGrupos (/igrupos?k=...), guardada na variável IGRUPOS_PORTAL_KEY */
export function getIgruposPortalKey(): string | null {
  const key = (process.env.IGRUPOS_PORTAL_KEY || '').trim();
  return key.length >= 16 ? key : null;
}

export function hasValidIgruposPortalKey(req: NextRequest): boolean {
  const expected = getIgruposPortalKey();
  const given = (req.headers.get('x-igrupos-key') || '').trim();
  if (!expected || !given || given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/**
 * iGrupos ficam livres para o link público (/igrupos), sem login.
 * Só bloqueia quem está logado com perfil de Líder de Time ou Voluntário (como antes).
 */
export async function canAccessIgrupos(req: NextRequest): Promise<boolean> {
  if (hasValidIgruposPortalKey(req)) return true;
  if (!req.headers.get('authorization')) return true;
  const caller = await getVerifiedCaller(req);
  return !(caller?.role === 'lider_time' || caller?.role === 'volunteer');
}

/** Assinatura dos links de aprovação enviados por e-mail (impede aprovar contas sem o link oficial) */
export function signApprovalLink(profileId: string, action: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return crypto.createHmac('sha256', secret).update(`${profileId}:${action}`).digest('hex').slice(0, 32);
}

export function isValidApprovalSignature(profileId: string, action: string, sig: string | null): boolean {
  if (!sig || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const expected = signApprovalLink(profileId, action);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
