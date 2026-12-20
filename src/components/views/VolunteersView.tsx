'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import { authFetch } from '@/lib/supabase/authFetch';
import { parseMinistryList } from '@/lib/ministryUtils';
import type { ExtraMinistry } from '@/app/api/volunteer-ministries/route';
import { Volunteer, MinistryLeaderRecord } from '@/types/hangout';
import { 
  Users, 
  Plus, 
  Search, 
  Building2, 
  Trash2, 
  Edit2, 
  AlertTriangle, 
  CheckCircle2, 
  X, 
  Loader2,
  ShieldCheck,
  Crown,
  UserPlus
} from 'lucide-react';

export const VolunteersView: React.FC = () => {
  const { volunteers, ministries, addVolunteer, updateVolunteer, deleteVolunteer, refreshData } = useHangout();
  const { profile } = useAuth();

  const isBaseLeader =
    profile?.role === 'lider_base' ||
    profile?.role === 'conselho' ||
    profile?.role === 'lider_ministerio';
  const isCouncil = false;
  const isTeamLeader = profile?.role === 'lider_time';
  const isMinistryLeader = false;

  const userMinistries = useMemo(() => {
    const parsed = parseMinistryList(profile?.ministry);
    return parsed.length > 0 ? parsed : [OFFICIAL_MINISTRIES[0].name];
  }, [profile?.ministry]);

  // Ministérios extras: existem só na Base de Voluntários (não entram em Dados de Cultos nem nas métricas)
  const [extraMinistries, setExtraMinistries] = useState<ExtraMinistry[]>([]);
  const loadExtraMinistries = useCallback(async () => {
    try {
      const res = await fetch('/api/volunteer-ministries', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.ministries)) setExtraMinistries(data.ministries);
    } catch {
      // lista extra é opcional
    }
  }, []);
  useEffect(() => {
    loadExtraMinistries();
  }, [loadExtraMinistries]);

  // Lista oficial (idêntica à tela de Dados do Culto) + ministérios extras da base de voluntários
  const officialMinistryList = useMemo(() => {
    const official = OFFICIAL_MINISTRIES.map((om) => {
      const dbMatch = ministries.find((m) => m.name === om.name);
      return {
        id: dbMatch?.id || om.name,
        name: om.name,
        description: om.description,
        color_hex: dbMatch?.color_hex || om.color,
        isExtra: false,
      };
    });
    const officialNames = new Set(official.map((o) => o.name.toLowerCase()));
    const extras = extraMinistries
      .filter((em) => !officialNames.has(em.name.toLowerCase()))
      .map((em) => ({
        id: em.id,
        name: em.name,
        description: em.description || 'Ministério da base de voluntários (sem dados de culto)',
        color_hex: em.color,
        isExtra: true,
      }));
    return [...official, ...extras];
  }, [ministries, extraMinistries]);

  // Modal "Novo Ministério"
  const [isMinistryModalOpen, setIsMinistryModalOpen] = useState(false);
  const [newMinistryName, setNewMinistryName] = useState('');
  const [newMinistryDescription, setNewMinistryDescription] = useState('');
  const [savingMinistry, setSavingMinistry] = useState(false);
  const [ministryError, setMinistryError] = useState<string | null>(null);

  const handleCreateMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMinistryName.trim()) {
      setMinistryError('Informe o nome do ministério.');
      return;
    }
    try {
      setSavingMinistry(true);
      setMinistryError(null);
      const res = await authFetch('/api/volunteer-ministries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newMinistryName.trim(), description: newMinistryDescription.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMinistryError(json.error || 'Erro ao salvar ministério.');
        return;
      }
      setIsMinistryModalOpen(false);
      setNewMinistryName('');
      setNewMinistryDescription('');
      await loadExtraMinistries();
    } catch {
      setMinistryError('Erro de conexão ao salvar ministério.');
    } finally {
      setSavingMinistry(false);
    }
  };

  const handleDeleteExtraMinistry = async (id: string, name: string) => {
    if (!confirm(`Remover o ministério "${name}" da lista? Os voluntários continuam cadastrados.`)) return;
    try {
      const res = await authFetch(`/api/volunteer-ministries?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error || 'Erro ao remover ministério.');
        return;
      }
      await loadExtraMinistries();
    } catch {
      alert('Erro de conexão ao remover ministério.');
    }
  };

  // Sub-abas de visualização (somente Base Completa, Por Ministério e Painel dos 10 Ministérios)
  const [viewMode, setViewMode] = useState<'all' | 'by_ministry' | 'ministries_overview'>('all');
  
  // Filtros ativos
  const [selectedMinistryFilter, setSelectedMinistryFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Líderes de ministério vindos de /api/leadership
  const [ministryLeaders, setMinistryLeaders] = useState<MinistryLeaderRecord[]>([]);
  const [isLoadingLeaders, setIsLoadingLeaders] = useState(false);

  const loadMinistryLeaders = useCallback(async () => {
    try {
      setIsLoadingLeaders(true);
      const res = await authFetch('/api/leadership');
      if (res.ok) {
        const data = await res.json();
        setMinistryLeaders(Array.isArray(data.ministryLeaders) ? data.ministryLeaders : []);
      }
    } catch (err) {
      console.error('Erro ao carregar líderes de ministério:', err);
    } finally {
      setIsLoadingLeaders(false);
    }
  }, []);

  useEffect(() => {
    loadMinistryLeaders();
  }, [loadMinistryLeaders]);

  const leadersByMinistry = useMemo(() => {
    const map: Record<string, MinistryLeaderRecord[]> = {};
    for (const m of OFFICIAL_MINISTRIES) {
      map[m.name] = [];
    }
    for (const leader of ministryLeaders) {
      for (const mName of leader.ministries || []) {
        if (!map[mName]) map[mName] = [];
        map[mName].push(leader);
      }
    }
    return map;
  }, [ministryLeaders]);

  // Modal de Criação / Edição de Voluntário (Nome, Sobrenome e Múltiplos Ministérios)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVolunteer, setEditingVolunteer] = useState<Volunteer | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedMinistries, setSelectedMinistries] = useState<string[]>([OFFICIAL_MINISTRIES[0].name]);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal de Líder de Ministério
  const [isLeaderModalOpen, setIsLeaderModalOpen] = useState(false);
  const [editingLeader, setEditingLeader] = useState<MinistryLeaderRecord | null>(null);
  const [leaderName, setLeaderName] = useState('');
  const [leaderMinistries, setLeaderMinistries] = useState<string[]>([OFFICIAL_MINISTRIES[0].name]);
  const [leaderModalError, setLeaderModalError] = useState<string | null>(null);
  const [isSavingLeader, setIsSavingLeader] = useState(false);

  // Modal de Confirmação de Exclusão
  const [volunteerToDelete, setVolunteerToDelete] = useState<Volunteer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showFeedback = (message: string, type: 'success' | 'error') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback(null), 4500);
  };

  // Abrir Modal de Criação de Voluntário
  const handleOpenCreateModal = () => {
    setEditingVolunteer(null);
    setFirstName('');
    setLastName('');
    setModalError(null);
    const defaultMin =
      selectedMinistryFilter !== 'all'
        ? selectedMinistryFilter
        : isMinistryLeader
          ? userMinistries[0]
          : OFFICIAL_MINISTRIES[0].name;
    setSelectedMinistries([defaultMin]);
    setIsModalOpen(true);
  };

  // Abrir Modal de Edição de Voluntário
  const handleOpenEditModal = (v: Volunteer) => {
    const parts = (v.full_name || '').trim().split(/\s+/).filter(Boolean);
    setEditingVolunteer(v);
    setFirstName(parts[0] || '');
    setLastName(parts.slice(1).join(' '));
    setModalError(null);
    const mins = v.ministries && v.ministries.length > 0 ? v.ministries : parseMinistryList(v.ministry);
    setSelectedMinistries(mins.length > 0 ? mins : [OFFICIAL_MINISTRIES[0].name]);
    setIsModalOpen(true);
  };

  const toggleVolunteerMinistry = (ministryName: string) => {
    setSelectedMinistries((prev) =>
      prev.includes(ministryName) ? prev.filter((m) => m !== ministryName) : [...prev, ministryName]
    );
  };

  // Salvar Voluntário (Criar ou Atualizar)
  const handleSubmitVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    setModalError(null);

    if (!cleanFirst) {
      setModalError('Por favor, informe o nome do voluntário.');
      return;
    }
    if (!cleanLast) {
      setModalError('Por favor, informe o sobrenome do voluntário.');
      return;
    }
    if (selectedMinistries.length === 0) {
      setModalError('Selecione pelo menos 1 ministério para o voluntário.');
      return;
    }

    const combinedFullName = `${cleanFirst} ${cleanLast}`;

    try {
      setIsSubmitting(true);

      if (editingVolunteer) {
        await updateVolunteer(editingVolunteer.id, {
          full_name: combinedFullName,
          phone: undefined,
          team: undefined,
          ministry: selectedMinistries[0],
          ministries: selectedMinistries
        });
        showFeedback(`Voluntário ${combinedFullName} atualizado com sucesso!`, 'success');
      } else {
        await addVolunteer({
          full_name: combinedFullName,
          ministry: selectedMinistries[0],
          ministries: selectedMinistries,
          status: 'active'
        });
        showFeedback(`Voluntário ${combinedFullName} cadastrado com sucesso!`, 'success');
      }

      setIsModalOpen(false);
      await refreshData();
    } catch (err: any) {
      console.error(err);
      setModalError(err?.message || 'Erro ao salvar voluntário.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Abrir Modal de Líder de Ministério
  const handleOpenCreateLeaderModal = (defaultMinistry?: string) => {
    setEditingLeader(null);
    setLeaderName('');
    setLeaderModalError(null);
    setLeaderMinistries([defaultMinistry || (selectedMinistryFilter !== 'all' ? selectedMinistryFilter : OFFICIAL_MINISTRIES[0].name)]);
    setIsLeaderModalOpen(true);
  };

  const handleOpenEditLeaderModal = (leader: MinistryLeaderRecord) => {
    setEditingLeader(leader);
    setLeaderName(leader.full_name);
    setLeaderModalError(null);
    setLeaderMinistries(leader.ministries && leader.ministries.length > 0 ? leader.ministries : [OFFICIAL_MINISTRIES[0].name]);
    setIsLeaderModalOpen(true);
  };

  const toggleLeaderMinistry = (ministryName: string) => {
    setLeaderMinistries((prev) =>
      prev.includes(ministryName) ? prev.filter((m) => m !== ministryName) : [...prev, ministryName]
    );
  };

  const handleSubmitLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = leaderName.trim();
    setLeaderModalError(null);

    if (!cleanName) {
      setLeaderModalError('Informe o nome completo do líder.');
      return;
    }
    if (leaderMinistries.length === 0) {
      setLeaderModalError('Selecione pelo menos 1 ministério para este líder.');
      return;
    }

    try {
      setIsSavingLeader(true);
      const res = await authFetch('/api/leadership', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_leader',
          id: editingLeader?.id,
          full_name: cleanName,
          ministries: leaderMinistries,
          addMode: editingLeader ? 'replace' : 'merge'
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setLeaderModalError(json.error || 'Erro ao salvar líder de ministério.');
        return;
      }
      if (Array.isArray(json.ministryLeaders)) {
        setMinistryLeaders(json.ministryLeaders);
      } else {
        await loadMinistryLeaders();
      }
      setIsLeaderModalOpen(false);
      showFeedback(`Líder ${cleanName} atualizado com sucesso!`, 'success');
    } catch (err: any) {
      setLeaderModalError(err?.message || 'Erro de conexão ao salvar líder.');
    } finally {
      setIsSavingLeader(false);
    }
  };

  const handleRemoveLeaderFromMinistry = async (leader: MinistryLeaderRecord, ministryName: string) => {
    try {
      const res = await authFetch('/api/leadership', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_leader_ministry',
          id: leader.id,
          full_name: leader.full_name,
          ministry: ministryName
        })
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.ministryLeaders)) {
        setMinistryLeaders(json.ministryLeaders);
        showFeedback(`${leader.full_name} desvinculado de ${ministryName}.`, 'success');
      } else {
        showFeedback(json.error || 'Erro ao desvincular líder.', 'error');
      }
    } catch {
      showFeedback('Erro ao desvincular líder.', 'error');
    }
  };

  const handleDeleteLeader = async (leader: MinistryLeaderRecord) => {
    try {
      setIsSavingLeader(true);
      const res = await authFetch('/api/leadership', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_leader',
          id: leader.id,
          full_name: leader.full_name
        })
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.ministryLeaders)) {
        setMinistryLeaders(json.ministryLeaders);
        setIsLeaderModalOpen(false);
        showFeedback(`Líder ${leader.full_name} removido dos ministérios.`, 'success');
      } else {
        setLeaderModalError(json.error || 'Erro ao remover líder.');
      }
    } catch {
      setLeaderModalError('Erro ao remover líder.');
    } finally {
      setIsSavingLeader(false);
    }
  };

  // Excluir Voluntário
  const handleDeleteVolunteer = async () => {
    if (!volunteerToDelete) return;
    try {
      setIsDeleting(true);
      await deleteVolunteer(volunteerToDelete.id);
      showFeedback(`Voluntário ${volunteerToDelete.full_name} removido com sucesso.`, 'success');
      setVolunteerToDelete(null);
      await refreshData();
    } catch (err: any) {
      showFeedback(err?.message || 'Erro ao excluir voluntário.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtragem dos Voluntários
  const filteredVolunteers = useMemo(() => {
    return volunteers.filter(v => {
      const q = searchTerm.toLowerCase();
      const volMinistries = v.ministries && v.ministries.length > 0 ? v.ministries : parseMinistryList(v.ministry || 'Hangout');
      const matchesSearch =
        !q ||
        v.full_name.toLowerCase().includes(q) ||
        volMinistries.some(m => m.toLowerCase().includes(q));

      const matchesMinistry =
        selectedMinistryFilter === 'all' ||
        volMinistries.includes(selectedMinistryFilter);

      return matchesSearch && matchesMinistry;
    });
  }, [volunteers, searchTerm, selectedMinistryFilter]);

  // Se não for Líder Base, Conselho, Líder de Time nem Líder de Ministério, exibe tela de acesso restrito
  if (!isBaseLeader && !isCouncil && !isTeamLeader && !isMinistryLeader) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center rounded-3xl bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-4 dark:bg-amber-500/20 dark:text-amber-400">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-black text-slate-900 dark:text-white">Acesso Restrito à Liderança</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md">
          A gestão e o cadastro de voluntários são de acesso exclusivo para Pastores, Conselho, Líderes de Time e Líderes de Ministério.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">Gestão de Voluntários & Ministérios</h2>
            {isBaseLeader && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                Base Geral
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cadastro simples de voluntários vinculados exclusivamente aos 9 ministérios oficiais
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBaseLeader && (
            <button
              onClick={() => handleOpenCreateLeaderModal()}
              className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100 active:scale-95 transition-all dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
            >
              <Crown className="h-4 w-4" />
              <span>Cadastrar Líder</span>
            </button>
          )}
          {isBaseLeader && (
            <button
              onClick={() => {
                setMinistryError(null);
                setNewMinistryName('');
                setNewMinistryDescription('');
                setIsMinistryModalOpen(true);
              }}
              className="flex items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-100 active:scale-95 transition-all dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
            >
              <Building2 className="h-4 w-4" />
              <span>Novo Ministério</span>
            </button>
          )}
          <button
            onClick={handleOpenCreateModal}
            className="flex items-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Cadastrar Voluntário</span>
          </button>
        </div>
      </div>

      {/* Alerta de Feedback */}
      {feedback && (
        <div className={`flex items-center gap-2 rounded-2xl p-4 text-xs font-bold animate-in fade-in duration-200 ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30' 
            : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Navegação de Sub-Abas na Gestão de Voluntários */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
        <button
          onClick={() => { setViewMode('all'); setSelectedMinistryFilter('all'); }}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            viewMode === 'all'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Base Completa ({volunteers.length})</span>
        </button>

        <button
          onClick={() => {
            setViewMode('by_ministry');
            if (isMinistryLeader && (selectedMinistryFilter === 'all' || !userMinistries.includes(selectedMinistryFilter))) {
              setSelectedMinistryFilter(userMinistries[0]);
            }
          }}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            viewMode === 'by_ministry'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Por Ministério</span>
        </button>

        {!isMinistryLeader && !isTeamLeader && (
          <button
            onClick={() => setViewMode('ministries_overview')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
              viewMode === 'ministries_overview'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Gestão dos Ministérios</span>
          </button>
        )}
      </div>

      {/* Filtro por Ministério */}
      {viewMode === 'by_ministry' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {!isMinistryLeader && (
              <button
                onClick={() => setSelectedMinistryFilter('all')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all shrink-0 ${
                  selectedMinistryFilter === 'all' ? 'bg-slate-900 text-white dark:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                Todos os Ministérios
              </button>
            )}
            {officialMinistryList.map((m) => {
              if (isMinistryLeader && !userMinistries.includes(m.name)) return null;
              const count = volunteers.filter(v => {
                const mins = v.ministries && v.ministries.length > 0 ? v.ministries : parseMinistryList(v.ministry);
                return mins.includes(m.name);
              }).length;

              return (
                <button
                  key={m.id}
                  onClick={() => setSelectedMinistryFilter(m.name)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                    selectedMinistryFilter === m.name 
                      ? 'bg-blue-600 text-white shadow-sm' 
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color_hex || '#2563EB' }} />
                  <span>{m.name}</span>
                  <span className="text-[10px] opacity-80">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Card de Líderes do Ministério Selecionado */}
          {selectedMinistryFilter !== 'all' && (
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 dark:border-amber-500/20 dark:bg-amber-950/20">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-500 text-white">
                    <Crown className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 dark:text-white">
                      Líderes do Ministério — {selectedMinistryFilter}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Responsáveis vinculados à liderança deste ministério
                    </p>
                  </div>
                </div>
                {isBaseLeader && (
                  <button
                    onClick={() => handleOpenCreateLeaderModal(selectedMinistryFilter)}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 transition-colors"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Vincular Líder</span>
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {isLoadingLeaders && (leadersByMinistry[selectedMinistryFilter] || []).length === 0 ? (
                  <span className="text-xs text-slate-500 dark:text-slate-400">Carregando líderes...</span>
                ) : (leadersByMinistry[selectedMinistryFilter] || []).length === 0 ? (
                  <span className="text-xs italic text-slate-500 dark:text-slate-400">
                    Nenhum líder vinculado a {selectedMinistryFilter} até o momento.
                  </span>
                ) : (
                  (leadersByMinistry[selectedMinistryFilter] || []).map((leader) => (
                    <div
                      key={leader.id}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs dark:border-amber-500/30 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <Crown className="h-3 w-3 text-amber-500 shrink-0" />
                      <span>{leader.full_name}</span>
                      {isBaseLeader && (
                        <>
                          <button
                            onClick={() => handleOpenEditLeaderModal(leader)}
                            className="ml-1 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                            title="Editar ministérios do líder"
                          >
                            <Edit2 className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => handleRemoveLeaderFromMinistry(leader, selectedMinistryFilter)}
                            className="rounded-md p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                            title={`Desvincular de ${selectedMinistryFilter}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SEÇÃO PRINCIPAL: LISTA / TABELA DE VOLUNTÁRIOS */}
      {viewMode !== 'ministries_overview' && (
        <div className="space-y-4">
          {/* Barra de Busca */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por nome do voluntário ou ministério..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500"
              />
            </div>

            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Total listado: <strong className="text-slate-800 dark:text-white">{filteredVolunteers.length}</strong>
            </div>
          </div>

          {/* Tabela de Voluntários */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Nome e Sobrenome</th>
                    <th className="px-5 py-3.5">Ministério(s)</th>
                    <th className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredVolunteers.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-12 text-center text-slate-400">
                        <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                        <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200">Nenhum voluntário encontrado</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Clique em "Cadastrar Voluntário" para adicionar um novo membro.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredVolunteers.map((v) => {
                      const volMinistries = v.ministries && v.ministries.length > 0 ? v.ministries : parseMinistryList(v.ministry || 'Hangout');

                      return (
                        <tr key={v.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-5 py-3.5 font-bold text-slate-900 dark:text-white">
                            {v.full_name}
                          </td>

                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              {volMinistries.map((mName) => {
                                const minColor = officialMinistryList.find(m => m.name === mName)?.color_hex || '#2563EB';
                                return (
                                  <span
                                    key={mName}
                                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shadow-2xs"
                                    style={{ backgroundColor: minColor }}
                                  >
                                    {mName}
                                  </span>
                                );
                              })}
                            </div>
                          </td>

                          <td className="px-5 py-3.5 text-right space-x-1">
                            <button
                              onClick={() => handleOpenEditModal(v)}
                              className="rounded-xl p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-500/20 dark:hover:text-blue-400 transition-colors"
                              title="Editar voluntário"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            {isBaseLeader && (
                              <button
                                onClick={() => setVolunteerToDelete(v)}
                                className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400 transition-colors"
                                title="Excluir voluntário"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VISÃO GERAL DOS 10 MINISTÉRIOS */}
      {viewMode === 'ministries_overview' && !isMinistryLeader && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Building2 className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <span>Painel dos 9 Ministérios Oficiais</span>
            </h3>
            {isBaseLeader && (
              <button
                onClick={() => handleOpenCreateLeaderModal()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-700 transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Cadastrar / Vincular Líder</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {officialMinistryList.map((min) => {
              const count = volunteers.filter(v => {
                const mins = v.ministries && v.ministries.length > 0 ? v.ministries : parseMinistryList(v.ministry);
                return mins.includes(min.name);
              }).length;
              const minLeaders = leadersByMinistry[min.name] || [];

              return (
                <div key={min.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: min.color_hex || '#2563EB' }} />
                        <h4 className="font-black text-slate-900 dark:text-white text-base">{min.name}</h4>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-black text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {count} voluntários
                        </span>
                        {min.isExtra && isBaseLeader && (
                          <button
                            type="button"
                            onClick={() => handleDeleteExtraMinistry(min.id, min.name)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                            title="Remover ministério da lista"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {min.description}
                    </p>

                    {/* Líderes deste ministério */}
                    <div className="mt-3.5 rounded-2xl bg-slate-50 p-3 border border-slate-100 dark:bg-slate-950/50 dark:border-slate-800">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Crown className="h-3 w-3 text-amber-500" />
                          <span>Líderes ({minLeaders.length})</span>
                        </span>
                        {isBaseLeader && (
                          <button
                            onClick={() => handleOpenCreateLeaderModal(min.name)}
                            className="text-[10px] font-bold text-amber-600 hover:underline dark:text-amber-400"
                          >
                            + Vincular
                          </button>
                        )}
                      </div>

                      {minLeaders.length === 0 ? (
                        <p className="text-[11px] italic text-slate-400 dark:text-slate-500">
                          Sem líder vinculado
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {minLeaders.map((leader) => (
                            <span
                              key={leader.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200/80 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:border-amber-500/30 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {isBaseLeader ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditLeaderModal(leader)}
                                  className="hover:text-blue-600 dark:hover:text-blue-400"
                                  title="Editar vínculos do líder"
                                >
                                  {leader.full_name}
                                </button>
                              ) : (
                                <span>{leader.full_name}</span>
                              )}
                              {isBaseLeader && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLeaderFromMinistry(leader, min.name)}
                                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                                  title={`Desvincular de ${min.name}`}
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <button
                      onClick={() => {
                        setViewMode('by_ministry');
                        setSelectedMinistryFilter(min.name);
                      }}
                      className="font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Ver voluntários do ministério →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Criação / Edição de Voluntário (Nome, Sobrenome e Múltiplos Ministérios) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    {editingVolunteer ? 'Editar Voluntário' : 'Cadastrar Voluntário'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Informe nome, sobrenome e selecione um ou mais ministérios</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitVolunteer} className="p-6 space-y-4">
              {modalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Nome *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Lucas"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Sobrenome *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Silva"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              </div>

              {/* Múltiplos Ministérios */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Ministérios * ({selectedMinistries.length} selecionado{selectedMinistries.length === 1 ? '' : 's'})
                  </label>
                  <span className="text-[10px] text-slate-400">Clique para marcar/desmarcar</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {officialMinistryList.map((m) => {
                    const isSelected = selectedMinistries.includes(m.name);
                    return (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => toggleVolunteerMinistry(m.name)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-all text-left ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-500/60 dark:bg-blue-500/20 dark:text-blue-200'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color_hex || '#2563EB' }} />
                          <span className="truncate">{m.name}</span>
                        </span>
                        {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSubmitting ? 'Salvando...' : editingVolunteer ? 'Atualizar Voluntário' : 'Salvar Voluntário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Cadastro / Edição de Líder de Ministério */}
      {isLeaderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-md shadow-amber-500/20">
                  <Crown className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    {editingLeader ? 'Editar Líder de Ministério' : 'Cadastrar / Vincular Líder'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Um líder pode liderar vários ministérios sem duplicar cadastro
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsLeaderModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitLeader} className="p-6 space-y-4">
              {leaderModalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{leaderModalError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Nome Completo do Líder *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Eduardo Piccini"
                  value={leaderName}
                  onChange={(e) => setLeaderName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
                {!editingLeader && ministryLeaders.length > 0 && (
                  <div className="mt-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                      Ou selecione um líder já cadastrado para vincular a mais ministérios:
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {ministryLeaders.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => {
                            setEditingLeader(l);
                            setLeaderName(l.full_name);
                            setLeaderMinistries(l.ministries || []);
                          }}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-amber-400 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-amber-500/20"
                        >
                          {l.full_name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Ministérios Liderados * ({leaderMinistries.length} selecionado{leaderMinistries.length === 1 ? '' : 's'})
                  </label>
                  <span className="text-[10px] text-slate-400">Múltipla escolha</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {officialMinistryList.map((m) => {
                    const isSelected = leaderMinistries.includes(m.name);
                    return (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => toggleLeaderMinistry(m.name)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-all text-left ${
                          isSelected
                            ? 'border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color_hex || '#2563EB' }} />
                          <span className="truncate">{m.name}</span>
                        </span>
                        {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                {editingLeader ? (
                  <button
                    type="button"
                    disabled={isSavingLeader}
                    onClick={() => handleDeleteLeader(editingLeader)}
                    className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/15"
                  >
                    Remover Líder
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsLeaderModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingLeader}
                    className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-amber-600/30 hover:bg-amber-700 disabled:opacity-50"
                  >
                    {isSavingLeader ? 'Salvando...' : editingLeader ? 'Salvar Alterações' : 'Salvar Líder'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {volunteerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 mb-4 dark:bg-rose-500/20 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <h3 className="font-black text-slate-900 dark:text-white text-lg">Excluir Voluntário</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Tem certeza que deseja remover <strong>{volunteerToDelete.full_name}</strong> ({volunteerToDelete.ministries?.length ? volunteerToDelete.ministries.join(', ') : (volunteerToDelete.ministry || 'Hangout')})? Essa ação não pode ser desfeita.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setVolunteerToDelete(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                onClick={handleDeleteVolunteer}
                disabled={isDeleting}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-rose-600/30 hover:bg-rose-700 disabled:opacity-50"
              >
                {isDeleting && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>Excluir Voluntário</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Novo Ministério (só para a Base de Voluntários) */}
      {isMinistryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleCreateMinistry}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">Novo Ministério</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aparece só na Base de Voluntários. Não entra em Dados de Cultos nem nas métricas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMinistryModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {ministryError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                {ministryError}
              </div>
            )}

            <div>
              <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Nome do ministério *</label>
              <input
                type="text"
                autoFocus
                maxLength={60}
                value={newMinistryName}
                onChange={(e) => setNewMinistryName(e.target.value)}
                placeholder="Ex: Kids, Intercessão, Som..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Descrição (opcional)</label>
              <input
                type="text"
                maxLength={200}
                value={newMinistryDescription}
                onChange={(e) => setNewMinistryDescription(e.target.value)}
                placeholder="O que esse ministério faz"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsMinistryModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingMinistry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                {savingMinistry ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>Adicionar Ministério</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
