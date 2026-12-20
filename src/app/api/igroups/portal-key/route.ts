import { NextRequest, NextResponse } from 'next/server';
import { getIgruposPortalKey, getVerifiedLeader } from '@/lib/supabase/serverAuth';

/** Devolve a chave do link oficial dos iGrupos — só para a liderança logada compartilhar */
export async function GET(req: NextRequest) {
  if (!(await getVerifiedLeader(req))) {
    return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 });
  }
  const key = getIgruposPortalKey();
  if (!key) {
    return NextResponse.json({ error: 'Link dos iGrupos ainda não configurado.' }, { status: 503 });
  }
  return NextResponse.json({ key });
}
