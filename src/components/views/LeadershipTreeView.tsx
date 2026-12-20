'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import { authFetch } from '@/lib/supabase/authFetch';
import {
  PastorNode,
  CouncilCoupleNode,
  CustomLeadershipMinistry,
  TreeMinistryLeaderItem,
} from '@/types/hangout';
import {
  GitFork,
  Crown,
  HeartHandshake,
  Building2,
  UserPlus,
  Plus,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  ShieldAlert,
  Check,
} from 'lucide-react';

const CUSTOM_MINISTRY_COLORS = [
  '#0EA5E9',
  '#8B5CF6',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#6366F1',
  '#F97316',
];

export const LeadershipTreeView: React.FC = () => {
  const { profile } = useAuth();
  const isBaseLeader =
    profile?.role === 'lider_base' ||
    profile?.role === 'conselho' ||
    profile?.role === 'lider_ministerio';

  const [pastors, setPastors] = useState<PastorNode[]>([]);
  const [councilCouples, setCouncilCouples] = useState<CouncilCoupleNode[]>([]);
  const [customMinistries, setCustomMinistries] = useState<CustomLeadershipMinistry[]>([]);
  const [treeLeaders, setTreeLeaders] = useState<Record<string, TreeMinistryLeaderItem[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Modal Pastor (Nível 1)
  const [isPastorModalOpen, setIsPastorModalOpen] = useState(false);
  const [editingPastor, setEditingPastor] = useState<PastorNode | null>(null);
  const [pastorName, setPastorName] = useState('');
  const [pastorRoleLabel, setPastorRoleLabel] = useState('Pastores');

  // Modal Conselho (Nível 2)
  const [isCouncilModalOpen, setIsCouncilModalOpen] = useState(false);
  const [editingCouncil, setEditingCouncil] = useState<CouncilCoupleNode | null>(null);
  const [councilName, setCouncilName] = useState('');
  const [councilMinistries, setCouncilMinistries] = useState<string[]>([]);

  // Modal Ministério Exclusivo (Nível 3 - exclusivo desta aba)
  const [isCustomMinModalOpen, setIsCustomMinModalOpen] = useState(false);
  const [editingCustomMin, setEditingCustomMin] = useState<CustomLeadershipMinistry | null>(null);
  const [customMinName, setCustomMinName] = useState('');
  const [customMinColor, setCustomMinColor] = useState(CUSTOM_MINISTRY_COLORS[0]);

  // Adição / edição direta de líderes dentro do próprio Nível 3 (sem vínculo com Voluntários/Usuários)
  const [addingLeaderMinistry, setAddingLeaderMinistry] = useState<string | null>(null);
  const [newLeaderInput, setNewLeaderInput] = useState('');
  const [editingLeaderState, setEditingLeaderState] = useState<{
    ministry: string;
    leaderId: string;
    name: string;
  } | null>(null);

  const showFeedback = (message: string, type: 'success' | 'error') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchLeadershipData = useCallback(async () => {
    if (!isBaseLeader) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const res = await authFetch('/api/leadership?scope=tree');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Falha ao carregar estrutura de liderança');
      }
      const data = await res.json();
      setPastors(Array.isArray(data.pastors) ? data.pastors : []);
      setCouncilCouples(Array.isArray(data.councilCouples) ? data.councilCouples : []);
      setCustomMinistries(Array.isArray(data.customMinistries) ? data.customMinistries : []);
      setTreeLeaders(data.treeLeaders && typeof data.treeLeaders === 'object' ? data.treeLeaders : {});
    } catch (err: any) {
      showFeedback(err?.message || 'Erro ao carregar árvore de liderança.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [isBaseLeader]);

  useEffect(() => {
    fetchLeadershipData();
  }, [fetchLeadershipData]);

  const persistTree = async (
    nextPastors: PastorNode[],
    nextCouncil: CouncilCoupleNode[],
    nextCustomMinistries: CustomLeadershipMinistry[],
    nextTreeLeaders: Record<string, TreeMinistryLeaderItem[]>,
    successMsg: string
  ) => {
    try {
      setIsSaving(true);
      const res = await authFetch('/api/leadership', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_tree',
          pastors: nextPastors,
          councilCouples: nextCouncil,
          customMinistries: nextCustomMinistries,
          treeLeaders: nextTreeLeaders,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showFeedback(json.error || 'Erro ao salvar alterações.', 'error');
        return false;
      }
      setPastors(Array.isArray(json.pastors) ? json.pastors : nextPastors);
      setCouncilCouples(Array.isArray(json.councilCouples) ? json.councilCouples : nextCouncil);
      setCustomMinistries(Array.isArray(json.customMinistries) ? json.customMinistries : nextCustomMinistries);
      setTreeLeaders(
        json.treeLeaders && typeof json.treeLeaders === 'object' ? json.treeLeaders : nextTreeLeaders
      );
      showFeedback(successMsg, 'success');
      return true;
    } catch (err: any) {
      showFeedback(err?.message || 'Erro ao salvar estrutura de liderança.', 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Lista combinada de ministérios disponíveis somente na Estrutura de Liderança
  const allTreeMinistries = useMemo(() => {
    const base = OFFICIAL_MINISTRIES.map((m) => ({
      id: m.name,
      name: m.name,
      color: m.color,
      isCustom: false,
    }));
    const existingNames = new Set(base.map((m) => m.name.toLowerCase()));
    const customs = customMinistries
      .filter((cm) => !existingNames.has(cm.name.toLowerCase()))
      .map((cm) => ({
        id: cm.id,
        name: cm.name,
        color: cm.color || '#0EA5E9',
        isCustom: true,
        customObj: cm,
      }));
    return [...base, ...customs];
  }, [customMinistries]);

  const getMinistryColor = (name: string) => {
    const customMatch = customMinistries.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (customMatch) return customMatch.color || '#0EA5E9';
    return OFFICIAL_MINISTRIES.find((m) => m.name.toLowerCase() === name.toLowerCase())?.color || '#2563EB';
  };

  const isCustomMinistry = (name: string) =>
    customMinistries.some((c) => c.name.toLowerCase() === name.toLowerCase());

  // --- Handlers Nível 1: Pastores ---
  const openCreatePastor = () => {
    setEditingPastor(null);
    setPastorName('');
    setPastorRoleLabel('Pastores');
    setIsPastorModalOpen(true);
  };

  const openEditPastor = (p: PastorNode) => {
    setEditingPastor(p);
    setPastorName(p.name);
    setPastorRoleLabel(p.title || 'Pastores');
    setIsPastorModalOpen(true);
  };

  const handleSavePastor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastorName.trim()) return;
    const nextPastors = editingPastor
      ? pastors.map((p) =>
          p.id === editingPastor.id
            ? { ...p, name: pastorName.trim(), title: pastorRoleLabel.trim() || 'Pastores' }
            : p
        )
      : [
          ...pastors,
          {
            id: `pastor-${Date.now()}`,
            name: pastorName.trim(),
            title: pastorRoleLabel.trim() || 'Pastores',
          },
        ];

    const ok = await persistTree(
      nextPastors,
      councilCouples,
      customMinistries,
      treeLeaders,
      editingPastor ? 'Pastor atualizado!' : 'Pastor adicionado!'
    );
    if (ok) setIsPastorModalOpen(false);
  };

  const handleDeletePastor = async (id: string) => {
    const nextPastors = pastors.filter((p) => p.id !== id);
    await persistTree(nextPastors, councilCouples, customMinistries, treeLeaders, 'Pastor removido.');
  };

  // --- Handlers Nível 2: Conselho ---
  const openCreateCouncil = () => {
    setEditingCouncil(null);
    setCouncilName('');
    setCouncilMinistries([]);
    setIsCouncilModalOpen(true);
  };

  const openEditCouncil = (c: CouncilCoupleNode) => {
    setEditingCouncil(c);
    setCouncilName(c.names);
    setCouncilMinistries(c.ministries || []);
    setIsCouncilModalOpen(true);
  };

  const toggleCouncilMinistry = (minName: string) => {
    setCouncilMinistries((prev) =>
      prev.includes(minName) ? prev.filter((m) => m !== minName) : [...prev, minName]
    );
  };

  const handleSaveCouncil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!councilName.trim()) return;
    const nextCouncil = editingCouncil
      ? councilCouples.map((c) =>
          c.id === editingCouncil.id
            ? { ...c, names: councilName.trim(), ministries: councilMinistries }
            : c
        )
      : [
          ...councilCouples,
          {
            id: `council-${Date.now()}`,
            names: councilName.trim(),
            ministries: councilMinistries,
          },
        ];

    const ok = await persistTree(
      pastors,
      nextCouncil,
      customMinistries,
      treeLeaders,
      editingCouncil ? 'Conselho atualizado!' : 'Integrante adicionado ao Conselho!'
    );
    if (ok) setIsCouncilModalOpen(false);
  };

  const handleDeleteCouncil = async (id: string) => {
    const nextCouncil = councilCouples.filter((c) => c.id !== id);
    await persistTree(pastors, nextCouncil, customMinistries, treeLeaders, 'Removido do Conselho.');
  };

  const handleUnlinkMinistryFromCouncil = async (councilId: string, minName: string) => {
    const nextCouncil = councilCouples.map((c) =>
      c.id === councilId ? { ...c, ministries: (c.ministries || []).filter((m) => m !== minName) } : c
    );
    await persistTree(
      pastors,
      nextCouncil,
      customMinistries,
      treeLeaders,
      `Ministério ${minName} desvinculado.`
    );
  };

  // --- Handlers Ministérios Exclusivos da Estrutura de Liderança ---
  const openCreateCustomMinistry = () => {
    setEditingCustomMin(null);
    setCustomMinName('');
    setCustomMinColor(CUSTOM_MINISTRY_COLORS[0]);
    setIsCustomMinModalOpen(true);
  };

  const openEditCustomMinistry = (cm: CustomLeadershipMinistry) => {
    setEditingCustomMin(cm);
    setCustomMinName(cm.name);
    setCustomMinColor(cm.color || CUSTOM_MINISTRY_COLORS[0]);
    setIsCustomMinModalOpen(true);
  };

  const handleSaveCustomMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customMinName.trim();
    if (!cleanName) return;

    const duplicateOfficial = OFFICIAL_MINISTRIES.some(
      (m) => m.name.toLowerCase() === cleanName.toLowerCase()
    );
    const duplicateCustom = customMinistries.some(
      (cm) =>
        cm.name.toLowerCase() === cleanName.toLowerCase() &&
        (!editingCustomMin || cm.id !== editingCustomMin.id)
    );

    if (duplicateOfficial || duplicateCustom) {
      showFeedback(`Já existe um ministério chamado "${cleanName}".`, 'error');
      return;
    }

    let nextCustom = [...customMinistries];
    let nextCouncil = [...councilCouples];
    let nextTreeLeaders = { ...treeLeaders };

    if (editingCustomMin) {
      const oldName = editingCustomMin.name;
      nextCustom = customMinistries.map((cm) =>
        cm.id === editingCustomMin.id ? { ...cm, name: cleanName, color: customMinColor } : cm
      );
      if (oldName !== cleanName) {
        nextCouncil = councilCouples.map((c) => ({
          ...c,
          ministries: (c.ministries || []).map((m) => (m === oldName ? cleanName : m)),
        }));
        if (nextTreeLeaders[oldName]) {
          nextTreeLeaders[cleanName] = nextTreeLeaders[oldName];
          delete nextTreeLeaders[oldName];
        }
      }
    } else {
      nextCustom.push({
        id: `cm-${Date.now()}`,
        name: cleanName,
        color: customMinColor,
      });
    }

    const ok = await persistTree(
      pastors,
      nextCouncil,
      nextCustom,
      nextTreeLeaders,
      editingCustomMin
        ? `Ministério exclusivo "${cleanName}" atualizado!`
        : `Ministério exclusivo "${cleanName}" cadastrado!`
    );
    if (ok) setIsCustomMinModalOpen(false);
  };

  const handleDeleteCustomMinistry = async (cm: CustomLeadershipMinistry) => {
    const nextCustom = customMinistries.filter((item) => item.id !== cm.id);
    const nextCouncil = councilCouples.map((c) => ({
      ...c,
      ministries: (c.ministries || []).filter((m) => m.toLowerCase() !== cm.name.toLowerCase()),
    }));
    const nextTreeLeaders = { ...treeLeaders };
    delete nextTreeLeaders[cm.name];

    const ok = await persistTree(
      pastors,
      nextCouncil,
      nextCustom,
      nextTreeLeaders,
      `Ministério exclusivo "${cm.name}" removido.`
    );
    if (ok) setIsCustomMinModalOpen(false);
  };

  // --- Handlers Líderes Diretos dentro do Nível 3 ---
  const handleAddDirectLeader = async (minName: string) => {
    const clean = newLeaderInput.trim();
    if (!clean) return;
    const current = treeLeaders[minName] || [];
    const nextLeadersMap: Record<string, TreeMinistryLeaderItem[]> = {
      ...treeLeaders,
      [minName]: [...current, { id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: clean }],
    };

    setNewLeaderInput('');
    setAddingLeaderMinistry(null);
    await persistTree(
      pastors,
      councilCouples,
      customMinistries,
      nextLeadersMap,
      `Líder "${clean}" adicionado em ${minName}!`
    );
  };

  const handleSaveEditedLeader = async () => {
    if (!editingLeaderState) return;
    const clean = editingLeaderState.name.trim();
    if (!clean) return;

    const current = treeLeaders[editingLeaderState.ministry] || [];
    const nextLeadersMap: Record<string, TreeMinistryLeaderItem[]> = {
      ...treeLeaders,
      [editingLeaderState.ministry]: current.map((item) =>
        item.id === editingLeaderState.leaderId ? { ...item, name: clean } : item
      ),
    };

    setEditingLeaderState(null);
    await persistTree(
      pastors,
      councilCouples,
      customMinistries,
      nextLeadersMap,
      'Nome do líder atualizado!'
    );
  };

  const handleDeleteDirectLeader = async (minName: string, leaderId: string) => {
    const current = treeLeaders[minName] || [];
    const nextLeadersMap: Record<string, TreeMinistryLeaderItem[]> = {
      ...treeLeaders,
      [minName]: current.filter((item) => item.id !== leaderId),
    };

    await persistTree(
      pastors,
      councilCouples,
      customMinistries,
      nextLeadersMap,
      `Líder removido de ${minName}.`
    );
  };

  const linkedMinistriesSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of councilCouples) {
      for (const m of c.ministries || []) {
        s.add(m.toLowerCase());
      }
    }
    return s;
  }, [councilCouples]);

  const unlinkedMinistries = useMemo(
    () => allTreeMinistries.filter((m) => !linkedMinistriesSet.has(m.name.toLowerCase())),
    [allTreeMinistries, linkedMinistriesSet]
  );

  // Proteção explícita: exclusiva do Líder Base
  if (!isBaseLeader) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-black text-slate-900 dark:text-white">
          Acesso Exclusivo à Liderança
        </h3>
        <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
          A aba Estrutura de Liderança é restrita aos perfis Pastores, Conselho e Líder de Ministério.
        </p>
      </div>
    );
  }

  const renderMinistryNode = (minName: string, councilId?: string) => {
    const minColor = getMinistryColor(minName);
    const minLeaders = treeLeaders[minName] || [];
    const customObj = customMinistries.find((c) => c.name.toLowerCase() === minName.toLowerCase());
    const isAddingHere = addingLeaderMinistry === minName;

    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 dark:border-slate-700 dark:bg-slate-800/70">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: minColor }} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[9px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  3º Nível — Ministério
                </span>
                {customObj && (
                  <span className="rounded-md bg-cyan-100 px-1.5 py-0.2 text-[9px] font-bold text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300">
                    Exclusivo
                  </span>
                )}
              </div>
              <h5 className="text-xs font-black text-slate-900 dark:text-white truncate">{minName}</h5>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAddingLeaderMinistry(isAddingHere ? null : minName);
                setNewLeaderInput('');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-300"
              title={`Escrever líder para ${minName}`}
            >
              <UserPlus className="h-3 w-3" />
              <span>Líder</span>
            </button>
            {customObj && (
              <button
                type="button"
                onClick={() => openEditCustomMinistry(customObj)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-blue-600 dark:hover:bg-slate-700"
                title="Editar ministério exclusivo"
              >
                <Edit2 className="h-3 w-3" />
              </button>
            )}
            {councilId && (
              <button
                type="button"
                onClick={() => handleUnlinkMinistryFromCouncil(councilId, minName)}
                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20"
                title="Desvincular deste integrante do Conselho"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Líderes diretamente dentro do próprio Nível 3 (sem criar 4º nível) */}
        <div className="mt-2.5 rounded-xl border border-amber-200/70 bg-white/80 p-2.5 dark:border-amber-500/20 dark:bg-slate-900/70">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Líderes ({minLeaders.length})
            </span>
          </div>

          {minLeaders.length === 0 && !isAddingHere ? (
            <p className="text-[11px] italic text-slate-400 dark:text-slate-500">
              Nenhum líder informado. Clique em &quot;+ Líder&quot; para adicionar.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {minLeaders.map((leader) => {
                const isEditing =
                  editingLeaderState?.ministry === minName &&
                  editingLeaderState?.leaderId === leader.id;

                if (isEditing && editingLeaderState) {
                  return (
                    <div key={leader.id} className="flex items-center gap-1 w-full sm:w-auto">
                      <input
                        type="text"
                        autoFocus
                        value={editingLeaderState.name}
                        onChange={(e) =>
                          setEditingLeaderState({ ...editingLeaderState, name: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEditedLeader();
                          } else if (e.key === 'Escape') {
                            setEditingLeaderState(null);
                          }
                        }}
                        className="rounded-lg border border-blue-400 bg-white px-2 py-1 text-[11px] font-bold text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleSaveEditedLeader}
                        className="rounded-lg bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                        title="Salvar nome"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLeaderState(null)}
                        className="rounded-lg bg-slate-200 p-1 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300"
                        title="Cancelar"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={leader.id}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] font-bold text-slate-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-slate-100"
                  >
                    <Crown className="h-3 w-3 text-amber-500 shrink-0" />
                    <span>{leader.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingLeaderState({
                          ministry: minName,
                          leaderId: leader.id,
                          name: leader.name,
                        })
                      }
                      className="ml-0.5 rounded p-0.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                      title="Editar nome"
                    >
                      <Edit2 className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDirectLeader(minName, leader.id)}
                      className="rounded p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      title="Excluir nome"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {isAddingHere && (
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                placeholder="Digite o nome do líder..."
                value={newLeaderInput}
                onChange={(e) => setNewLeaderInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDirectLeader(minName);
                  } else if (e.key === 'Escape') {
                    setAddingLeaderMinistry(null);
                  }
                }}
                className="flex-1 rounded-xl border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none dark:border-amber-500/40 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                disabled={isSaving || !newLeaderInput.trim()}
                onClick={() => handleAddDirectLeader(minName)}
                className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Adicionar
              </button>
              <button
                type="button"
                onClick={() => setAddingLeaderMinistry(null)}
                className="rounded-xl border border-slate-200 px-2 py-1.5 text-[11px] font-bold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl flex items-center gap-2">
            <GitFork className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            <span>Estrutura de Liderança</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Árvore em 3 níveis: 1º Nível Pastores • 2º Nível Conselho • 3º Nível Ministérios (com líderes integrados)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openCreatePastor}
            className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition-colors dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Pastor</span>
          </button>
          <button
            onClick={openCreateCouncil}
            className="flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-700 hover:bg-purple-100 transition-colors dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Conselho</span>
          </button>
          <button
            onClick={openCreateCustomMinistry}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Ministério Exclusivo</span>
          </button>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl p-4 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30'
              : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Legenda dos 3 Níveis */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2.5 dark:border-indigo-500/20 dark:bg-indigo-950/30">
          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">1º Nível</span>
          <span className="text-xs font-black text-slate-900 dark:text-white">Pastores</span>
        </div>
        <div className="rounded-2xl border border-purple-200/80 bg-purple-50/70 px-3.5 py-2.5 dark:border-purple-500/20 dark:bg-purple-950/30">
          <span className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400 block">2º Nível</span>
          <span className="text-xs font-black text-slate-900 dark:text-white">Conselho</span>
        </div>
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 dark:border-blue-500/20 dark:bg-blue-950/30">
          <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 block">3º Nível</span>
          <span className="text-xs font-black text-slate-900 dark:text-white">Ministérios &amp; Líderes</span>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-3 text-xs font-bold text-slate-500 dark:text-slate-400">Carregando estrutura hierárquica...</p>
        </div>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-slate-900 overflow-x-auto">
          <div className="min-w-[300px] flex flex-col items-center">
            {/* ==================== 1º NÍVEL – PASTORES ==================== */}
            <div className="flex flex-col items-center w-full">
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-indigo-100 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                <Sparkles className="h-3 w-3" />
                <span>1º Nível — Pastores</span>
              </span>

              {pastors.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/40 px-6 py-4 text-center dark:border-indigo-500/30 dark:bg-indigo-950/20">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Nenhum pastor cadastrado</p>
                  <button
                    onClick={openCreatePastor}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Adicionar Pastor</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap justify-center gap-3">
                  {pastors.map((pastor) => (
                    <div
                      key={pastor.id}
                      className="relative group flex items-center gap-3 rounded-2xl border-2 border-indigo-500 bg-gradient-to-br from-indigo-600 to-blue-700 px-5 py-3.5 text-white shadow-lg shadow-indigo-600/20"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 shrink-0">
                        <Crown className="h-5 w-5 text-amber-300" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-100 block">
                          {pastor.title || 'Pastores'}
                        </span>
                        <h3 className="text-sm font-black tracking-tight">{pastor.name}</h3>
                      </div>
                      <div className="ml-2 flex items-center gap-1">
                        <button
                          onClick={() => openEditPastor(pastor)}
                          className="rounded-lg p-1.5 text-white/80 hover:bg-white/20 hover:text-white transition-colors"
                          title="Editar Pastor"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeletePastor(pastor.id)}
                          className="rounded-lg p-1.5 text-white/80 hover:bg-rose-500/80 hover:text-white transition-colors"
                          title="Remover Pastor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {councilCouples.length > 0 && (
                <div className="h-8 w-0.5 bg-slate-300 dark:bg-slate-700" />
              )}
            </div>

            {/* ==================== 2º NÍVEL – CONSELHO ==================== */}
            {councilCouples.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-purple-300 bg-purple-50/40 px-6 py-5 text-center dark:border-purple-500/30 dark:bg-purple-950/20">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Nenhum integrante do Conselho cadastrado ainda.</p>
                <button
                  onClick={openCreateCouncil}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-purple-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Cadastrar Conselho</span>
                </button>
              </div>
            ) : (
              <div className="w-full flex flex-col items-center">
                {councilCouples.length > 1 && (
                  <div className="hidden lg:block w-3/4 h-0.5 bg-slate-300 dark:bg-slate-700" />
                )}

                <div className="w-full grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
                  {councilCouples.map((couple) => {
                    const coupleMins = couple.ministries || [];
                    return (
                      <div key={couple.id} className="flex flex-col items-center">
                        <div className="h-5 w-0.5 bg-slate-300 dark:bg-slate-700" />

                        {/* Card do Conselho (2º Nível) */}
                        <div className="w-full rounded-2xl border-2 border-purple-400/80 bg-purple-50/90 p-4 shadow-sm dark:border-purple-500/50 dark:bg-purple-950/40">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600 text-white shrink-0">
                                <HeartHandshake className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 block">
                                  2º Nível — Conselho
                                </span>
                                <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                                  {couple.names}
                                </h4>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => openEditCouncil(couple)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-purple-200/70 hover:text-purple-800 dark:text-slate-300 dark:hover:bg-purple-500/20"
                                title="Editar Conselho e Ministérios"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteCouncil(couple.id)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                                title="Remover do Conselho"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between text-[11px] text-purple-800/80 dark:text-purple-300/80">
                            <span>{coupleMins.length} ministério(s) vinculado(s)</span>
                            <button
                              onClick={() => openEditCouncil(couple)}
                              className="font-bold text-purple-700 hover:underline dark:text-purple-300"
                            >
                              + Vincular Ministério
                            </button>
                          </div>
                        </div>

                        {/* ==================== 3º NÍVEL – MINISTÉRIOS (Líderes dentro do próprio Nível 3) ==================== */}
                        {coupleMins.length > 0 && (
                          <div className="w-full flex flex-col items-center">
                            <div className="h-5 w-0.5 bg-slate-300 dark:bg-slate-700" />
                            <div className="w-full space-y-3 pl-3 border-l-2 border-slate-200 dark:border-slate-700 ml-4">
                              {coupleMins.map((minName) => (
                                <div key={minName} className="relative pl-4">
                                  <div className="absolute left-0 top-5 w-4 h-0.5 bg-slate-300 dark:bg-slate-700" />
                                  {renderMinistryNode(minName, couple.id)}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Ministérios sem integrante do Conselho vinculado */}
            {unlinkedMinistries.length > 0 && (
              <div className="mt-10 w-full border-t border-slate-200 pt-6 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>Ministérios ainda sem Conselho vinculado ({unlinkedMinistries.length})</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Edite um integrante do Conselho acima para vincular estes ministérios na árvore, ou gerencie seus líderes diretamente abaixo.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {unlinkedMinistries.map((m) => (
                    <div key={m.name}>{renderMinistryNode(m.name)}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL PASTOR (1º NÍVEL) ==================== */}
      {isPastorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {editingPastor ? 'Editar Pastor (1º Nível)' : 'Adicionar Pastor (1º Nível)'}
              </h3>
              <button onClick={() => setIsPastorModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePastor} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Nome do Pastor / Casal Pastoral *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Prs. Ketlin e Patrick Storck"
                  value={pastorName}
                  onChange={(e) => setPastorName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Rótulo do Nível
                </label>
                <input
                  type="text"
                  placeholder="Pastores"
                  value={pastorRoleLabel}
                  onChange={(e) => setPastorRoleLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPastorModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSaving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL CONSELHO (2º NÍVEL) ==================== */}
      {isCouncilModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {editingCouncil ? 'Editar Conselho' : 'Cadastrar no Conselho'}
              </h3>
              <button onClick={() => setIsCouncilModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCouncil} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Nome(s) no Conselho *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Andriza e Mateus Garcias"
                  value={councilName}
                  onChange={(e) => setCouncilName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-purple-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    3º Nível — Ministérios vinculados ({councilMinistries.length})
                  </label>
                  <button
                    type="button"
                    onClick={openCreateCustomMinistry}
                    className="text-[11px] font-bold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    + Criar Ministério Exclusivo
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {allTreeMinistries.map((m) => {
                    const isSelected = councilMinistries.includes(m.name);
                    return (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => toggleCouncilMinistry(m.name)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-all text-left ${
                          isSelected
                            ? 'border-purple-500 bg-purple-50 text-purple-900 dark:border-purple-500/60 dark:bg-purple-500/20 dark:text-purple-200'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                          <span className="truncate">{m.name}</span>
                        </span>
                        {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCouncilModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-purple-600 px-5 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Conselho'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL MINISTÉRIO EXCLUSIVO (SOMENTE ESTRUTURA DE LIDERANÇA) ==================== */}
      {isCustomMinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div>
                <h3 className="font-black text-slate-900 dark:text-white text-base">
                  {editingCustomMin ? 'Editar Ministério Exclusivo' : 'Novo Ministério Exclusivo'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Existe apenas na aba Estrutura de Liderança (não afeta Cultos, Voluntários ou gráficos)
                </p>
              </div>
              <button onClick={() => setIsCustomMinModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomMinistry} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Nome do Ministério *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: iGrupos, Consolidação, Dança..."
                  value={customMinName}
                  onChange={(e) => setCustomMinName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1.5">
                  Cor do Cartão
                </label>
                <div className="flex flex-wrap gap-2">
                  {CUSTOM_MINISTRY_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCustomMinColor(hex)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        customMinColor === hex ? 'border-slate-900 scale-110 dark:border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {editingCustomMin ? (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleDeleteCustomMinistry(editingCustomMin)}
                    className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400"
                  >
                    Excluir
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCustomMinModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isSaving ? 'Salvando...' : 'Salvar Ministério'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
