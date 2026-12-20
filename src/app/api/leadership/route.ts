import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  CouncilCoupleNode,
  CustomLeadershipMinistry,
  MinistryLeaderRecord,
  PastorNode,
  TreeMinistryLeaderItem,
} from '@/types/hangout';
import { normalizePersonName, parseMinistryList } from '@/lib/ministryUtils';
import { getVerifiedCaller } from '@/lib/supabase/serverAuth';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gybbjalhfvwditihhlcf.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const TREE_TOKEN = 'leadership_tree_v1';
const LEADERS_TOKEN = 'ministry_leaders_v1';
const SEED_TOKEN = 'leadership_seed_v1';

const DEFAULT_HANGOUT_LEADERS: MinistryLeaderRecord[] = [
  { id: 'leader-nicole', full_name: 'Nicole Piccini', ministries: ['Hangout'], source: 'manual' },
  { id: 'leader-eduardo', full_name: 'Eduardo Piccini', ministries: ['Hangout'], source: 'manual' },
  { id: 'leader-josue', full_name: 'Josué Henk', ministries: ['Hangout'], source: 'manual' },
  { id: 'leader-isabelle', full_name: 'Isabelle Henk', ministries: ['Hangout'], source: 'manual' },
];

const DEFAULT_COUNCIL_COUPLES: CouncilCoupleNode[] = [
  { id: 'couple-eduardo-nicole', names: 'Eduardo Piccini & Nicole Piccini', ministries: ['Hangout'] },
  { id: 'couple-josue-isabelle', names: 'Josué Henk & Isabelle Henk', ministries: ['Hangout'] },
];

async function ensureSeeded() {
  const { data: seedMarker } = await supabaseAdmin
    .from('shared_links')
    .select('id')
    .eq('token', SEED_TOKEN)
    .maybeSingle();

  if (seedMarker) return;

  const { data: existingLeaders } = await supabaseAdmin
    .from('shared_links')
    .select('id')
    .eq('token', LEADERS_TOKEN)
    .maybeSingle();

  if (!existingLeaders) {
    await supabaseAdmin.from('shared_links').upsert(
      {
        token: LEADERS_TOKEN,
        type: 'service',
        resource_id: 'ministry_leaders',
        title: JSON.stringify({ leaders: DEFAULT_HANGOUT_LEADERS }),
        is_active: false,
      },
      { onConflict: 'token' }
    );
  }

  const { data: existingTree } = await supabaseAdmin
    .from('shared_links')
    .select('id')
    .eq('token', TREE_TOKEN)
    .maybeSingle();

  if (!existingTree) {
    await supabaseAdmin.from('shared_links').upsert(
      {
        token: TREE_TOKEN,
        type: 'service',
        resource_id: 'leadership_tree',
        title: JSON.stringify({
          pastors: [],
          councilCouples: DEFAULT_COUNCIL_COUPLES,
          customMinistries: [],
        }),
        is_active: false,
      },
      { onConflict: 'token' }
    );
  }

  await supabaseAdmin.from('shared_links').upsert(
    {
      token: SEED_TOKEN,
      type: 'service',
      resource_id: 'seed_marker',
      title: 'seeded',
      is_active: false,
    },
    { onConflict: 'token' }
  );
}

async function readManualLeaders(): Promise<MinistryLeaderRecord[]> {
  const { data } = await supabaseAdmin
    .from('shared_links')
    .select('title')
    .eq('token', LEADERS_TOKEN)
    .maybeSingle();

  if (!data?.title) return [];
  try {
    const parsed = JSON.parse(data.title);
    return Array.isArray(parsed.leaders) ? parsed.leaders : [];
  } catch {
    return [];
  }
}

async function saveManualLeaders(leaders: MinistryLeaderRecord[]) {
  const { error } = await supabaseAdmin.from('shared_links').upsert(
    {
      token: LEADERS_TOKEN,
      type: 'service',
      resource_id: 'ministry_leaders',
      title: JSON.stringify({ leaders }),
      is_active: false,
    },
    { onConflict: 'token' }
  );
  if (error) throw new Error(error.message);
}

interface ParsedTreeState {
  pastors: PastorNode[];
  councilCouples: CouncilCoupleNode[];
  customMinistries: CustomLeadershipMinistry[];
  treeLeaders?: Record<string, TreeMinistryLeaderItem[]>;
}

async function readTree(): Promise<ParsedTreeState> {
  const { data } = await supabaseAdmin
    .from('shared_links')
    .select('title')
    .eq('token', TREE_TOKEN)
    .maybeSingle();

  if (!data?.title) {
    return { pastors: [], councilCouples: [], customMinistries: [] };
  }
  try {
    const parsed = JSON.parse(data.title);
    return {
      pastors: Array.isArray(parsed.pastors) ? parsed.pastors : [],
      councilCouples: Array.isArray(parsed.councilCouples) ? parsed.councilCouples : [],
      customMinistries: Array.isArray(parsed.customMinistries) ? parsed.customMinistries : [],
      treeLeaders:
        parsed.treeLeaders && typeof parsed.treeLeaders === 'object'
          ? parsed.treeLeaders
          : undefined,
    };
  } catch {
    return { pastors: [], councilCouples: [], customMinistries: [] };
  }
}

async function saveTree(
  pastors: PastorNode[],
  councilCouples: CouncilCoupleNode[],
  customMinistries: CustomLeadershipMinistry[],
  treeLeaders: Record<string, TreeMinistryLeaderItem[]>
) {
  const { error } = await supabaseAdmin.from('shared_links').upsert(
    {
      token: TREE_TOKEN,
      type: 'service',
      resource_id: 'leadership_tree',
      title: JSON.stringify({ pastors, councilCouples, customMinistries, treeLeaders }),
      is_active: false,
    },
    { onConflict: 'token' }
  );
  if (error) throw new Error(error.message);
}

async function buildCombinedLeaders(): Promise<MinistryLeaderRecord[]> {
  const [manualLeaders, { data: leaderProfiles }] = await Promise.all([
    readManualLeaders(),
    supabaseAdmin
      .from('profiles')
      .select('id, full_name, ministry, role, status, is_active')
      .eq('role', 'lider_ministerio')
      .eq('status', 'approved')
      .eq('is_active', true),
  ]);

  const byNormName = new Map<string, MinistryLeaderRecord>();

  for (const l of manualLeaders) {
    const norm = normalizePersonName(l.full_name);
    if (!norm) continue;
    byNormName.set(norm, {
      ...l,
      ministries: parseMinistryList(l.ministries),
      source: 'manual',
    });
  }

  for (const p of leaderProfiles || []) {
    const norm = normalizePersonName(p.full_name);
    if (!norm) continue;
    const profileMinistries = parseMinistryList(p.ministry);
    const existing = byNormName.get(norm);
    if (existing) {
      byNormName.set(norm, {
        ...existing,
        profile_id: p.id,
        ministries: parseMinistryList([...existing.ministries, ...profileMinistries]),
      });
    } else {
      byNormName.set(norm, {
        id: `profile-${p.id}`,
        full_name: p.full_name,
        ministries: profileMinistries,
        profile_id: p.id,
        source: 'profile',
      });
    }
  }

  return Array.from(byNormName.values()).sort((a, b) =>
    a.full_name.localeCompare(b.full_name, 'pt-BR')
  );
}

function buildSeededTreeLeaders(ministryLeaders: MinistryLeaderRecord[]): Record<string, TreeMinistryLeaderItem[]> {
  const seeded: Record<string, TreeMinistryLeaderItem[]> = {};
  for (const l of ministryLeaders) {
    for (const mName of l.ministries || []) {
      if (!seeded[mName]) seeded[mName] = [];
      if (!seeded[mName].some((x) => normalizePersonName(x.name) === normalizePersonName(l.full_name))) {
        seeded[mName].push({
          id: `tl-${crypto.randomBytes(4).toString('hex')}`,
          name: l.full_name,
        });
      }
    }
  }
  return seeded;
}

export async function GET(req: NextRequest) {
  try {
    // Lista pública só com os NOMES dos ministérios (oficiais + cadastrados na Estrutura da Liderança),
    // usada no cadastro de Líder de Ministério antes do login
    if (req.nextUrl.searchParams.get('scope') === 'ministries') {
      const tree = await readTree();
      const customMinistries = (tree.customMinistries || [])
        .map((c: { name?: string; color?: string }) => ({ name: String(c.name || '').trim(), color: c.color || '#0EA5E9' }))
        .filter((c: { name: string }) => c.name);
      return NextResponse.json({ customMinistries });
    }

    const caller = await getVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
    }

    const scope = req.nextUrl.searchParams.get('scope');
    const isFullLeader =
      caller.role === 'lider_base' ||
      caller.role === 'conselho' ||
      caller.role === 'lider_ministerio';

    if (scope === 'tree' && !isFullLeader) {
      return NextResponse.json(
        { error: 'Acesso negado: este perfil não pode acessar a Estrutura de Liderança.' },
        { status: 403 }
      );
    }

    if (caller.role === 'volunteer') {
      return NextResponse.json({ error: 'Acesso negado para este perfil.' }, { status: 403 });
    }

    await ensureSeeded();
    const ministryLeaders = await buildCombinedLeaders();

    // Perfis sem acesso total só recebem os líderes para a aba Voluntários
    if (!isFullLeader) {
      return NextResponse.json({ ministryLeaders });
    }

    const tree = await readTree();
    const treeLeaders = tree.treeLeaders ?? buildSeededTreeLeaders(ministryLeaders);

    return NextResponse.json({
      pastors: tree.pastors,
      councilCouples: tree.councilCouples,
      customMinistries: tree.customMinistries,
      treeLeaders,
      ministryLeaders,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao carregar estrutura de liderança';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Não autorizado. Faça login novamente.' }, { status: 401 });
    }
    if (caller.role !== 'lider_base' && caller.role !== 'conselho' && caller.role !== 'lider_ministerio') {
      return NextResponse.json(
        { error: 'Acesso negado: você não possui permissão para alterar a Estrutura de Liderança.' },
        { status: 403 }
      );
    }

    await ensureSeeded();
    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'save_tree') {
      const currentTree = await readTree();

      const pastors: PastorNode[] = Array.isArray(body.pastors)
        ? body.pastors
            .map((p: any) => ({
              id: String(p.id || `pastor-${crypto.randomBytes(4).toString('hex')}`),
              name: String(p.name || '').trim(),
              title: p.title ? String(p.title).trim() : undefined,
            }))
            .filter((p: PastorNode) => Boolean(p.name))
        : currentTree.pastors;

      const councilCouples: CouncilCoupleNode[] = Array.isArray(body.councilCouples)
        ? body.councilCouples
            .map((c: any) => ({
              id: String(c.id || `couple-${crypto.randomBytes(4).toString('hex')}`),
              names: String(c.names || '').trim(),
              ministries: parseMinistryList(c.ministries),
            }))
            .filter((c: CouncilCoupleNode) => Boolean(c.names))
        : currentTree.councilCouples;

      const customMinistries: CustomLeadershipMinistry[] = Array.isArray(body.customMinistries)
        ? body.customMinistries
            .map((cm: any) => ({
              id: String(cm.id || `cm-${crypto.randomBytes(4).toString('hex')}`),
              name: String(cm.name || '').trim(),
              color: String(cm.color || '#0EA5E9').trim(),
            }))
            .filter((cm: CustomLeadershipMinistry) => Boolean(cm.name))
        : currentTree.customMinistries;

      let treeLeaders: Record<string, TreeMinistryLeaderItem[]> = currentTree.treeLeaders || {};
      if (body.treeLeaders && typeof body.treeLeaders === 'object') {
        const sanitized: Record<string, TreeMinistryLeaderItem[]> = {};
        for (const [minName, list] of Object.entries(body.treeLeaders as Record<string, unknown>)) {
          if (!Array.isArray(list)) continue;
          sanitized[minName] = list
            .map((item: any) => ({
              id: String(item?.id || `tl-${crypto.randomBytes(4).toString('hex')}`),
              name: String(item?.name || '').trim(),
            }))
            .filter((item) => Boolean(item.name));
        }
        treeLeaders = sanitized;
      }

      await saveTree(pastors, councilCouples, customMinistries, treeLeaders);
      const ministryLeaders = await buildCombinedLeaders();
      return NextResponse.json({ pastors, councilCouples, customMinistries, treeLeaders, ministryLeaders });
    }

    if (action === 'upsert_leader') {
      const fullName = String(body.full_name || '').trim();
      const ministries = parseMinistryList(body.ministries);
      const leaderId = body.id ? String(body.id) : undefined;
      const addMode = body.addMode === 'merge' ? 'merge' : 'replace';

      if (!fullName) {
        return NextResponse.json({ error: 'Informe o nome do líder.' }, { status: 400 });
      }
      if (ministries.length === 0) {
        return NextResponse.json({ error: 'Selecione pelo menos um ministério.' }, { status: 400 });
      }

      const normTarget = normalizePersonName(fullName);
      const currentManual = await readManualLeaders();

      // Verifica se já existe perfil de líder de ministério aprovado com esse nome
      const { data: matchingProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, full_name, ministry, role, status, is_active')
        .eq('role', 'lider_ministerio')
        .neq('status', 'deleted');

      const matchedProf = (matchingProfile || []).find(
        (p) => normalizePersonName(p.full_name) === normTarget
      );

      const existingManualIdx = currentManual.findIndex(
        (l) => (leaderId && l.id === leaderId) || normalizePersonName(l.full_name) === normTarget
      );

      if (existingManualIdx >= 0) {
        const existing = currentManual[existingManualIdx];
        if (leaderId && existing.id !== leaderId && addMode === 'replace') {
          return NextResponse.json(
            { error: `Já existe um líder cadastrado com o nome "${existing.full_name}".` },
            { status: 400 }
          );
        }

        const nextMinistries =
          addMode === 'merge'
            ? parseMinistryList([...existing.ministries, ...ministries])
            : ministries;

        currentManual[existingManualIdx] = {
          ...existing,
          full_name: fullName,
          ministries: nextMinistries,
        };
      } else {
        const baseMinistries =
          addMode === 'merge' && matchedProf
            ? parseMinistryList([...parseMinistryList(matchedProf.ministry), ...ministries])
            : ministries;

        currentManual.push({
          id: `leader-${crypto.randomBytes(5).toString('hex')}`,
          full_name: fullName,
          ministries: baseMinistries,
          source: 'manual',
        });
      }

      await saveManualLeaders(currentManual);

      // Se existir um perfil de lider_ministerio correspondente, sincroniza os ministérios nele também
      if (matchedProf) {
        const finalProfileMins =
          addMode === 'merge'
            ? parseMinistryList([...parseMinistryList(matchedProf.ministry), ...ministries])
            : ministries;

        await supabaseAdmin
          .from('profiles')
          .update({
            ministry: finalProfileMins.join(', '),
            updated_at: new Date().toISOString(),
          })
          .eq('id', matchedProf.id);
      }

      const [tree, ministryLeaders] = await Promise.all([readTree(), buildCombinedLeaders()]);
      return NextResponse.json({
        pastors: tree.pastors,
        councilCouples: tree.councilCouples,
        ministryLeaders,
      });
    }

    if (action === 'remove_leader_ministry') {
      const id = String(body.id || '');
      const ministry = String(body.ministry || '').trim();
      const fullName = String(body.full_name || '').trim();
      if (!ministry) {
        return NextResponse.json({ error: 'Ministério é obrigatório.' }, { status: 400 });
      }

      const normTarget = normalizePersonName(fullName);
      const currentManual = await readManualLeaders();
      const updatedManual = currentManual
        .map((l) => {
          if (l.id === id || (normTarget && normalizePersonName(l.full_name) === normTarget)) {
            return {
              ...l,
              ministries: l.ministries.filter((m) => m.toLowerCase() !== ministry.toLowerCase()),
            };
          }
          return l;
        })
        .filter((l) => l.ministries.length > 0);

      await saveManualLeaders(updatedManual);

      // Se for um perfil lider_ministerio, também remove o vínculo desse ministério no profile
      if (id.startsWith('profile-') || normTarget) {
        const profileId = id.startsWith('profile-') ? id.replace('profile-', '') : null;
        const { data: profs } = await supabaseAdmin
          .from('profiles')
          .select('id, full_name, ministry, role')
          .eq('role', 'lider_ministerio');

        const match = (profs || []).find(
          (p) => (profileId && p.id === profileId) || (normTarget && normalizePersonName(p.full_name) === normTarget)
        );
        if (match) {
          const remaining = parseMinistryList(match.ministry).filter(
            (m) => m.toLowerCase() !== ministry.toLowerCase()
          );
          await supabaseAdmin
            .from('profiles')
            .update({
              ministry: remaining.join(', ') || null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', match.id);
        }
      }

      const [tree, ministryLeaders] = await Promise.all([readTree(), buildCombinedLeaders()]);
      return NextResponse.json({
        pastors: tree.pastors,
        councilCouples: tree.councilCouples,
        ministryLeaders,
      });
    }

    if (action === 'delete_leader') {
      const id = String(body.id || '');
      const fullName = String(body.full_name || '').trim();
      const normTarget = normalizePersonName(fullName);

      const currentManual = await readManualLeaders();
      const updatedManual = currentManual.filter(
        (l) => l.id !== id && (!normTarget || normalizePersonName(l.full_name) !== normTarget)
      );
      await saveManualLeaders(updatedManual);

      const [tree, ministryLeaders] = await Promise.all([readTree(), buildCombinedLeaders()]);
      return NextResponse.json({
        pastors: tree.pastors,
        councilCouples: tree.councilCouples,
        ministryLeaders,
      });
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro ao atualizar estrutura de liderança';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
