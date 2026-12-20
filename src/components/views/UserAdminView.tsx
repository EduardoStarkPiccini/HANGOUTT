'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useHangout } from '@/context/HangoutContext';
import { UserProfile, UserRole, UserStatus } from '@/types/hangout';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import { useLeadershipMinistries } from '@/lib/useLeadershipMinistries';
import { authFetch } from '@/lib/supabase/authFetch';
import { parseMinistryList, formatMinistryList } from '@/lib/ministryUtils';
import { 
  ShieldCheck, 
  Clock, 
  Users, 
  Sparkles, 
  Check, 
  X, 
  Search, 
  Filter, 
  RefreshCw, 
  AlertCircle,
  Layers,
  Building2,
  Crown,
  Trash2,
  AlertTriangle,
  Loader2,
  UserCheck,
  UserX,
  Power,
  RotateCcw,
  ShieldAlert,
  Calendar,
  Lock,
  Edit2,
  CheckCircle2,
  UserPlus,
  ArrowRightLeft
} from 'lucide-react';

const TEAMS = ['Time 1', 'Time 2', 'Time 3', 'Time 4'];

const ROLE_OPTIONS: { value: UserRole; label: string; desc: string }[] = [
  { value: 'lider_ministerio', label: 'Líder de Ministério', desc: 'Acesso total ao sistema' },
  { value: 'conselho', label: 'Conselho', desc: 'Acesso total ao sistema' },
  { value: 'lider_time', label: 'Líder de Time', desc: 'Cultos, captação de contatos e voluntários do time' },
  { value: 'volunteer', label: 'Voluntário', desc: 'Apenas Dados de Cultos e Captação de Contatos' },
  { value: 'lider_base', label: 'Pastores', desc: 'Acesso administrativo completo' },
];

export const UserAdminView: React.FC = () => {
  const { profile } = useAuth();
  const { refreshData: refreshHangout } = useHangout();

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  
  // Modais de ação
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [userToToggleActive, setUserToToggleActive] = useState<UserProfile | null>(null);
  const [userToEditMinistries, setUserToEditMinistries] = useState<UserProfile | null>(null);
  const [selectedUserMinistries, setSelectedUserMinistries] = useState<string[]>([]);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Modal de Alteração de Nível de Acesso
  const [userToChangeRole, setUserToChangeRole] = useState<UserProfile | null>(null);
  const [targetNewRole, setTargetNewRole] = useState<UserRole>('lider_time');
  const [targetNewTeam, setTargetNewTeam] = useState<string>('Time 1');
  const ministryOptions = useLeadershipMinistries();
  const [targetNewMinistries, setTargetNewMinistries] = useState<string[]>([OFFICIAL_MINISTRIES[0].name]);

  // Modal de Cadastro de Novo Usuário (apenas Nome, Senha e Nível de Acesso)
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState(false);
  const [createFullName, setCreateFullName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<UserRole>('lider_ministerio');
  const [createTeam, setCreateTeam] = useState<string>('Time 1');
  const [createMinistries, setCreateMinistries] = useState<string[]>([OFFICIAL_MINISTRIES[0].name]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  
  // Abas e Filtros
  const [activeTab, setActiveTab] = useState<'pending' | 'users' | 'teams' | 'ministries'>('pending');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'volunteer' | 'lider_time' | 'lider_ministerio' | 'conselho' | 'lider_base'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'inactive' | 'deleted'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Carregar todos os usuários do backend com verificação de líder base
  const loadProfiles = useCallback(async () => {
    if (!profile?.id) return;
    try {
      setLoading(true);
      const res = await authFetch('/api/admin/users');
      if (res.ok) {
        const data = await res.json();
        setProfiles(data.users || []);
      } else {
        console.error('Erro ao carregar usuários:', await res.text());
      }
    } catch (err) {
      console.error('Falha ao carregar lista de usuários:', err);
    } finally {
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  // Contagem de Líderes Base Ativos
  const activeBaseLeadersCount = useMemo(() => {
    return profiles.filter(
      (p) => p.role === 'lider_base' && p.is_active && p.status !== 'deleted'
    ).length;
  }, [profiles]);

  // Cadastrar Novo Usuário pelo Painel (Nome, Senha e Nível de Acesso — sem e-mail)
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const cleanName = createFullName.trim();
    if (!cleanName || !createPassword) {
      setCreateError('Informe nome e senha para cadastrar o usuário.');
      return;
    }
    if ((createRole === 'lider_ministerio' || createRole === 'volunteer') && createMinistries.length === 0) {
      setCreateError('Selecione pelo menos um ministério.');
      return;
    }

    try {
      setIsCreatingUser(true);
      const res = await authFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanName,
          password: createPassword,
          role: createRole,
          team: createRole === 'lider_time' || createRole === 'volunteer' ? createTeam : undefined,
          ministry:
            createRole === 'lider_ministerio' || createRole === 'volunteer'
              ? formatMinistryList(createMinistries)
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || 'Erro ao cadastrar usuário.');
        return;
      }

      setIsCreateUserModalOpen(false);
      setCreateFullName('');
      setCreatePassword('');
      setFeedback({ message: data.message || `Usuário ${cleanName} cadastrado com sucesso!`, type: 'success' });
      setTimeout(() => setFeedback(null), 4000);
      await loadProfiles();
      await refreshHangout();
    } catch {
      setCreateError('Erro de conexão ao cadastrar usuário.');
    } finally {
      setIsCreatingUser(false);
    }
  };

  // Aprovar ou Recusar Cadastro Pendente
  const handleUpdateStatus = async (userProfileId: string, status: UserStatus, name: string) => {
    try {
      setProcessingId(userProfileId);
      const res = await authFetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: userProfileId,
          updates: { status }
        })
      });

      if (res.ok) {
        setFeedback({
          message: status === 'approved' 
            ? `Acesso aprovado com sucesso para ${name}! O acesso permanecerá ativo.` 
            : `Solicitação de acesso recusada para ${name}.`,
          type: 'success'
        });
        await loadProfiles();
        await refreshHangout();
      } else {
        const data = await res.json();
        setFeedback({ message: data.error || 'Falha ao atualizar status.', type: 'error' });
      }
    } catch (err) {
      setFeedback({ message: 'Erro ao processar solicitação.', type: 'error' });
    } finally {
      setProcessingId(null);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Desativar ou Reativar Usuário
  const handleToggleDeactivate = async () => {
    if (!userToToggleActive) return;
    const willDeactivate = userToToggleActive.is_active;

    try {
      setIsActionLoading(true);
      const res = await authFetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: userToToggleActive.id,
          updates: {
            action: willDeactivate ? 'deactivate' : 'reactivate'
          }
        })
      });

      const data = await res.json();
      if (res.ok) {
        setFeedback({
          message: willDeactivate
            ? `Usuário ${userToToggleActive.full_name} desativado temporariamente.`
            : `Usuário ${userToToggleActive.full_name} reativado com sucesso.`,
          type: 'success'
        });
        setUserToToggleActive(null);
        await loadProfiles();
        await refreshHangout();
      } else {
        setFeedback({ message: data.error || 'Erro ao alterar ativação.', type: 'error' });
      }
    } catch (err) {
      setFeedback({ message: 'Erro de conexão.', type: 'error' });
    } finally {
      setIsActionLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Exclusão Segura com Preservação de Histórico
  const handleConfirmDelete = async () => {
    if (!userToDelete) return;

    try {
      setIsActionLoading(true);
      const res = await authFetch('/api/admin/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: userToDelete.id
        })
      });

      const data = await res.json();
      if (res.ok) {
        setFeedback({
          message: `Usuário ${userToDelete.full_name} excluído do sistema. Histórico e registros de cultos preservados.`,
          type: 'success'
        });
        setUserToDelete(null);
        await loadProfiles();
        await refreshHangout();
      } else {
        setFeedback({ message: data.error || 'Erro ao excluir usuário.', type: 'error' });
      }
    } catch (err) {
      setFeedback({ message: 'Erro ao processar exclusão.', type: 'error' });
    } finally {
      setIsActionLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Atualizar nível de acesso / time / ministério do usuário
  const handleUpdateUserTeamOrMinistry = async (userProfileId: string, updates: Partial<UserProfile>) => {
    try {
      setProcessingId(userProfileId);
      const res = await authFetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: userProfileId,
          updates
        })
      });

      if (res.ok) {
        setFeedback({ message: 'Nível de acesso e dados do usuário atualizados com sucesso.', type: 'success' });
        await loadProfiles();
        await refreshHangout();
      } else {
        const data = await res.json();
        setFeedback({ message: data.error || 'Falha ao atualizar.', type: 'error' });
      }
    } catch (err) {
      setFeedback({ message: 'Erro ao atualizar dados.', type: 'error' });
    } finally {
      setProcessingId(null);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleOpenChangeRoleModal = (u: UserProfile) => {
    setUserToChangeRole(u);
    setTargetNewRole(u.role);
    setTargetNewTeam(u.team && u.team.startsWith('Time ') ? u.team : 'Time 1');
    const parsedMins = parseMinistryList(u.ministry);
    setTargetNewMinistries(parsedMins.length > 0 ? parsedMins : [OFFICIAL_MINISTRIES[0].name]);
  };

  const handleSaveRoleChange = async () => {
    if (!userToChangeRole) return;
    if ((targetNewRole === 'lider_ministerio' || targetNewRole === 'volunteer') && targetNewMinistries.length === 0) {
      setFeedback({ message: 'Selecione pelo menos um ministério.', type: 'error' });
      setTimeout(() => setFeedback(null), 4000);
      return;
    }

    const updates: Partial<UserProfile> = {
      role: targetNewRole,
      team:
        targetNewRole === 'lider_base'
          ? 'Liderança Base'
          : targetNewRole === 'conselho'
          ? 'Conselho'
          : targetNewRole === 'lider_ministerio'
          ? 'Geral'
          : targetNewTeam,
      ministry:
        targetNewRole === 'lider_ministerio' || targetNewRole === 'volunteer'
          ? formatMinistryList(targetNewMinistries)
          : undefined,
    };

    await handleUpdateUserTeamOrMinistry(userToChangeRole.id, updates);
    setUserToChangeRole(null);
  };

  // Filtragem dos perfis (sem e-mail)
  const pendingProfiles = useMemo(() => {
    return profiles.filter((p) => p.status === 'pending' || (!p.is_active && !p.status && p.role !== 'lider_base'));
  }, [profiles]);

  const filteredUsers = useMemo(() => {
    return profiles.filter((p) => {
      // 1. Categoria
      let matchesCategory = true;
      if (categoryFilter !== 'all') {
        matchesCategory = p.role === categoryFilter;
      }

      // 2. Status
      let matchesStatus = true;
      if (statusFilter === 'approved') {
        matchesStatus = p.status === 'approved' && p.is_active;
      } else if (statusFilter === 'pending') {
        matchesStatus = p.status === 'pending';
      } else if (statusFilter === 'inactive') {
        matchesStatus = p.status === 'inactive' || (!p.is_active && p.status !== 'deleted');
      } else if (statusFilter === 'deleted') {
        matchesStatus = p.status === 'deleted';
      }

      // 3. Busca por Nome, Time ou Ministério
      const q = searchTerm.toLowerCase();
      const matchesSearch = 
        !q || 
        p.full_name.toLowerCase().includes(q) || 
        (p.team && p.team.toLowerCase().includes(q)) ||
        (p.ministry && p.ministry.toLowerCase().includes(q));

      // 4. Time
      let matchesTeam = true;
      if (teamFilter !== 'all') {
        matchesTeam = p.team === teamFilter;
      }

      return matchesCategory && matchesStatus && matchesSearch && matchesTeam;
    });
  }, [profiles, categoryFilter, statusFilter, searchTerm, teamFilter]);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 sm:text-2xl">Painel de Liderança</h2>
            <span className="rounded-full bg-purple-100 px-3 py-0.5 text-xs font-bold text-purple-800 border border-purple-200">
              Pastores, Conselho e Líderes de Ministério
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Aprovações em 1 clique, desativação temporária, gerenciamento dos 4 times e dos 9 ministérios
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setCreateFullName('');
              setCreatePassword('');
              setCreateRole('lider_ministerio');
              setCreateTeam('Time 1');
              setCreateMinistries([OFFICIAL_MINISTRIES[0].name]);
              setCreateError(null);
              setIsCreateUserModalOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 hover:bg-blue-700 transition-colors"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Cadastrar Usuário</span>
          </button>
          <button
            onClick={() => loadProfiles()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div className={`flex items-center gap-2 rounded-2xl p-4 text-xs font-bold transition-all shadow-xs ${
          feedback.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {feedback.type === 'success' ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Navegação entre Abas do Painel */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto">
        <button
          onClick={() => setActiveTab('pending')}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            activeTab === 'pending'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Aprovações Pendentes</span>
          {pendingProfiles.length > 0 && (
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
              activeTab === 'pending' ? 'bg-white text-blue-700' : 'bg-amber-500 text-white'
            }`}>
              {pendingProfiles.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            activeTab === 'users'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Gerenciamento de Usuários ({profiles.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('teams')}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            activeTab === 'teams'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Gestão dos 4 Times</span>
        </button>

        <button
          onClick={() => setActiveTab('ministries')}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            activeTab === 'ministries'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Gestão dos 9 Ministérios</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* 1. ABA DE APROVAÇÕES PENDENTES */}
      {/* ========================================================= */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 text-xs text-amber-900 leading-relaxed">
            <p className="font-bold flex items-center gap-1.5 text-amber-950 mb-1">
              <Sparkles className="h-4 w-4 text-amber-600" />
              Aprovação única e permanente
            </p>
            <p>
              Ao aprovar um Conselho, Líder de Time ou Líder de Ministério, o acesso será liberado de forma definitiva. 
              O usuário não precisará solicitar aprovação novamente em futuros acessos.
            </p>
          </div>

          {loading ? (
            <div className="py-16 text-center text-slate-400">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
              <p className="mt-2 text-xs font-bold">Carregando solicitações...</p>
            </div>
          ) : pendingProfiles.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400 bg-white">
              <UserCheck className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-slate-800">Tudo em dia!</p>
              <p className="text-xs text-slate-500">Nenhum cadastro pendente de aprovação no momento.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingProfiles.map((p) => {
                const isBase = p.role === 'lider_base';
                const isCouncil = p.role === 'conselho';
                const isTime = p.role === 'lider_time';
                const isMin = p.role === 'lider_ministerio';

                return (
                  <div key={p.id} className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-black text-slate-900 text-base">{p.full_name}</h4>
                          <span className={`inline-block mt-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isBase ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                            isCouncil ? 'bg-violet-100 text-violet-800 border border-violet-200' :
                            isTime ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                            isMin ? 'bg-indigo-100 text-indigo-800 border border-indigo-200' :
                            'bg-blue-100 text-blue-800 border border-blue-200'
                          }`}>
                            {isBase ? '👑 Pastores' : isCouncil ? '🤝 Conselho' : isTime ? '⚡ Líder de Time' : isMin ? '🎯 Líder de Ministério' : '🛡️ Voluntário'}
                          </span>
                        </div>

                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                          Pendente
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-2.5">
                        {p.team && (
                          <p><span className="font-bold text-slate-800">Time / Grupo:</span> {p.team}</p>
                        )}
                        {p.ministry && (
                          <p><span className="font-bold text-slate-800">Ministério Solicitado:</span> {p.ministry}</p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          Cadastrado em {new Date(p.created_at).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    </div>

                    {/* Botões de Ação */}
                    <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                      <button
                        onClick={() => handleUpdateStatus(p.id, 'rejected', p.full_name)}
                        disabled={processingId === p.id}
                        className="rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                      >
                        Recusar
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(p.id, 'approved', p.full_name)}
                        disabled={processingId === p.id}
                        className="flex items-center justify-center gap-1 rounded-xl bg-blue-600 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50"
                      >
                        {processingId === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        <span>Aprovar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. ABA DE GERENCIAMENTO DE USUÁRIOS (POR CATEGORIA & STATUS) */}
      {/* ========================================================= */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Filtros de Categoria, Status, Time e Busca */}
          <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
            {/* 1. Categorias */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase text-slate-400 mr-1">Categoria:</span>
              {[
                { key: 'all', label: 'Todos' },
                { key: 'conselho', label: 'Conselho' },
                { key: 'lider_ministerio', label: 'Líderes de Ministério' },
                { key: 'lider_time', label: 'Líderes de Time' },
                { key: 'volunteer', label: 'Voluntários' },
                { key: 'lider_base', label: 'Pastores' }
              ].map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCategoryFilter(c.key as any)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    categoryFilter === c.key
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* 2. Status e Busca */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por nome, time ou ministério..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">Todos os Status</option>
                  <option value="approved">✓ Aprovados / Ativos</option>
                  <option value="pending">⏳ Pendentes</option>
                  <option value="inactive">⏸️ Desativados</option>
                  <option value="deleted">🗑️ Excluídos</option>
                </select>

                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">Todos os Times</option>
                  {TEAMS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Lista de Usuários */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredUsers.length === 0 ? (
              <div className="col-span-full rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400 bg-white">
                <Users className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-700">Nenhum usuário encontrado</p>
                <p className="text-xs text-slate-500">Tente ajustar os filtros de categoria ou busca.</p>
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isBase = u.role === 'lider_base';
                const isCouncil = u.role === 'conselho';
                const isTime = u.role === 'lider_time';
                const isMin = u.role === 'lider_ministerio';
                const isDeleted = u.status === 'deleted';
                const isInactive = u.status === 'inactive' || (!u.is_active && !isDeleted && u.status !== 'pending');
                const isPending = u.status === 'pending';

                // Regra de Proteção do Administrador
                const isSelf = u.id === profile?.id;
                const isSoleBaseLeader = isBase && activeBaseLeadersCount <= 1;

                return (
                  <div 
                    key={u.id}
                    className={`flex flex-col justify-between rounded-3xl border p-5 shadow-xs bg-white transition-all hover:shadow-md ${
                      isDeleted ? 'border-rose-200 bg-rose-50/20 opacity-70' :
                      isInactive ? 'border-slate-300 bg-slate-50/50' :
                      'border-slate-200/90'
                    }`}
                  >
                    <div>
                      {/* Header do Card */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-black text-slate-900 text-base">{u.full_name}</h4>
                            {isSelf && (
                              <span className="rounded-md bg-blue-100 px-1.5 py-0.2 text-[9px] font-bold text-blue-800">
                                Você
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isBase ? 'bg-purple-100 text-purple-800' :
                              isCouncil ? 'bg-violet-100 text-violet-800' :
                              isTime ? 'bg-amber-100 text-amber-800' :
                              isMin ? 'bg-indigo-100 text-indigo-800' :
                              'bg-blue-100 text-blue-800'
                            }`}>
                              {isBase ? '👑 Pastores' : isCouncil ? '🤝 Conselho' : isTime ? '⚡ Líder de Time' : isMin ? '🎯 Líder de Ministério' : '🛡️ Voluntário'}
                            </span>

                            {u.team && (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                {u.team}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Status Badge */}
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          isDeleted ? 'bg-rose-100 text-rose-800 border border-rose-200' :
                          isInactive ? 'bg-slate-200 text-slate-700 border border-slate-300' :
                          isPending ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                          'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}>
                          {isDeleted ? 'Excluído' : isInactive ? 'Desativado' : isPending ? 'Pendente' : 'Ativo'}
                        </span>
                      </div>

                      {/* Informações de Ministério / Auditoria (sem e-mail) */}
                      <div className="mt-3.5 space-y-1.5 text-xs text-slate-600 border-t border-slate-100 pt-2.5">
                        {isMin && (
                          <div className="flex items-start justify-between gap-2">
                            <p className="flex-1">
                              <span className="font-bold text-slate-700">Ministério(s):</span>{' '}
                              {u.ministry || 'Nenhum vinculado'}
                            </p>
                            {!isDeleted && (
                              <button
                                onClick={() => {
                                  setUserToEditMinistries(u);
                                  setSelectedUserMinistries(parseMinistryList(u.ministry));
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 shrink-0"
                                title="Editar ministérios vinculados"
                              >
                                <Edit2 className="h-2.5 w-2.5" />
                                <span>Editar</span>
                              </button>
                            )}
                          </div>
                        )}
                        {!isMin && u.ministry && (
                          <p><span className="font-bold text-slate-700">Ministério:</span> {u.ministry}</p>
                        )}
                        {!isDeleted && (
                          <div className="pt-1">
                            <button
                              onClick={() => handleOpenChangeRoleModal(u)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/80 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition-colors"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              <span>Alterar Nível de Acesso</span>
                            </button>
                          </div>
                        )}
                        {isDeleted && u.deleted_at && (
                          <p className="text-[10px] text-rose-600 font-bold">
                            Excluído em {new Date(u.deleted_at).toLocaleDateString('pt-BR')} {u.deleted_by_name ? `por ${u.deleted_by_name}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Ações Administrativas */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      {isPending ? (
                        <div className="flex items-center gap-2 w-full">
                          <button
                            onClick={() => handleUpdateStatus(u.id, 'approved', u.full_name)}
                            disabled={processingId === u.id}
                            className="flex-1 rounded-xl bg-blue-600 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
                          >
                            Aprovar
                          </button>
                          <button
                            onClick={() => setUserToDelete(u)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                          >
                            Excluir
                          </button>
                        </div>
                      ) : isDeleted ? (
                        <span className="text-[11px] text-slate-400 italic">
                          Acesso revogado. Histórico de cultos mantido.
                        </span>
                      ) : (
                        <div className="flex items-center justify-between w-full">
                          {/* Botão Desativar / Reativar */}
                          <button
                            onClick={() => setUserToToggleActive(u)}
                            disabled={isSoleBaseLeader && isSelf}
                            title={isInactive ? 'Reativar acesso do usuário' : 'Desativar temporariamente o acesso'}
                            className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              isInactive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{isInactive ? 'Reativar' : 'Desativar'}</span>
                          </button>

                          {/* Botão Excluir Usuário */}
                          <button
                            onClick={() => setUserToDelete(u)}
                            disabled={isSoleBaseLeader || (isBase && isSelf)}
                            title={
                              isSoleBaseLeader
                                ? 'Não é possível excluir o único usuário Pastores ativo.'
                                : isBase && isSelf
                                ? 'Você não pode excluir sua própria conta de Pastores.'
                                : 'Excluir definitivamente o usuário revogando o acesso'
                            }
                            className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors ${
                              isSoleBaseLeader || (isBase && isSelf)
                                ? 'opacity-40 cursor-not-allowed text-slate-400'
                                : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Excluir</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. ABA DE GESTÃO DOS 4 TIMES */}
      {/* ========================================================= */}
      {activeTab === 'teams' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {TEAMS.map((teamName) => {
            const teamMembers = profiles.filter((p) => p.team === teamName && p.status !== 'deleted');
            const teamLeaders = teamMembers.filter((p) => p.role === 'lider_time');
            const teamVolunteers = teamMembers.filter((p) => p.role === 'volunteer');

            return (
              <div key={teamName} className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h3 className="text-base font-black text-slate-900">{teamName}</h3>
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-black text-blue-800">
                      {teamMembers.length} pessoas
                    </span>
                  </div>

                  {/* Líderes do Time */}
                  <div className="mt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 mb-1.5">
                      Liderança do Time
                    </p>
                    {teamLeaders.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Sem líder atribuído</p>
                    ) : (
                      teamLeaders.map((tl) => (
                        <div key={tl.id} className="rounded-xl bg-amber-50 p-2 text-xs font-bold text-amber-950 mb-1 flex items-center justify-between">
                          <span>{tl.full_name}</span>
                          <span className="text-[10px] text-amber-700 font-semibold">Líder</span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Voluntários do Time */}
                  <div className="mt-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Voluntários Integrados ({teamVolunteers.length})
                    </p>
                    <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                      {teamVolunteers.map((tv) => (
                        <div key={tv.id} className="rounded-xl bg-slate-50 p-2 text-xs text-slate-800 flex items-center justify-between">
                          <span className="truncate">{tv.full_name}</span>
                          <span className="text-[10px] text-slate-400 shrink-0 ml-1">{tv.ministry || 'Hangout'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================= */}
      {/* 4. ABA DE GESTÃO DOS 10 MINISTÉRIOS */}
      {/* ========================================================= */}
      {activeTab === 'ministries' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {ministryOptions.map((min) => {
            const minVolunteers = profiles.filter((p) => {
              if (p.status === 'deleted') return false;
              const list = (p.ministry || '').split(',').map((s) => s.trim().toLowerCase());
              return list.includes(min.name.toLowerCase());
            });
            const minLeaders = profiles.filter((p) => {
              if (p.role !== 'lider_ministerio' || p.status === 'deleted') return false;
              const list = (p.ministry || '').split(',').map((s) => s.trim().toLowerCase());
              return list.includes(min.name.toLowerCase());
            });

            return (
              <div key={min.name} className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h4 className="font-black text-slate-900 text-xs sm:text-sm">{min.name}</h4>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-black text-blue-700">
                      {minVolunteers.length}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400 line-clamp-2">{min.description}</p>

                  <div className="mt-3">
                    <p className="text-[10px] font-bold uppercase text-purple-700">Líderes:</p>
                    {minLeaders.length > 0 ? (
                      minLeaders.map((ml) => (
                        <span key={ml.id} className="text-xs font-bold text-slate-800 block truncate">{ml.full_name}</span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">Sem líder</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE DESATIVAÇÃO / REATIVAÇÃO */}
      {/* ========================================================= */}
      {userToToggleActive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className={`flex h-12 w-12 items-center justify-center rounded-2xl mb-4 ${
              userToToggleActive.is_active ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
            }`}>
              <Power className="h-6 w-6" />
            </div>

            <h3 className="text-base font-black text-slate-900">
              {userToToggleActive.is_active ? 'Desativar Usuário Temporariamente' : 'Reativar Usuário'}
            </h3>

            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              {userToToggleActive.is_active ? (
                <>
                  Deseja pausar o acesso de <strong>{userToToggleActive.full_name}</strong>?
                  O usuário não conseguirá entrar no sistema enquanto estiver desativado, 
                  mas seu cadastro, escalas e históricos serão 100% preservados.
                </>
              ) : (
                <>
                  Deseja restabelecer o acesso de <strong>{userToToggleActive.full_name}</strong> ao Hangout Dashboard?
                </>
              )}
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setUserToToggleActive(null)}
                disabled={isActionLoading}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleToggleDeactivate}
                disabled={isActionLoading}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-md transition-all active:scale-95 ${
                  userToToggleActive.is_active
                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/30'
                    : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30'
                }`}
              >
                {isActionLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{userToToggleActive.is_active ? 'Sim, Desativar' : 'Sim, Reativar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DEFINITIVA */}
      {/* ========================================================= */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 mb-4">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <h3 className="text-base font-black text-slate-900">Excluir Usuário do Sistema</h3>
            
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Tem certeza que deseja excluir o cadastro de <strong>{userToDelete.full_name}</strong> ({userToDelete.role})?
            </p>

            <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-[11px] text-slate-600 border border-slate-200/60 leading-relaxed">
              <p className="font-bold text-slate-800 mb-1">Preservação de Histórico Ativa:</p>
              <p>
                • O acesso do usuário será revogado permanentemente e suas credenciais de login serão excluídas.
                <br />
                • Cultos passados, escalas anteriores e presenças em que {userToDelete.full_name} serviu continuarão gravados para integridade dos dados históricos.
              </p>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setUserToDelete(null)}
                disabled={isActionLoading}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isActionLoading}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-rose-600/30 hover:bg-rose-700 disabled:opacity-50 transition-all active:scale-95"
              >
                {isActionLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Excluir Definitivamente</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE EDIÇÃO DE MINISTÉRIOS DO LÍDER DE MINISTÉRIO */}
      {/* ========================================================= */}
      {userToEditMinistries && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Ministérios do Líder</h3>
                  <p className="text-xs text-slate-500">{userToEditMinistries.full_name}</p>
                </div>
              </div>
              <button
                onClick={() => setUserToEditMinistries(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-3">
              Selecione todos os ministérios liderados por este usuário:
            </p>

            <div className="grid grid-cols-2 gap-2">
              {ministryOptions.map((m) => {
                const isSelected = selectedUserMinistries.includes(m.name);
                return (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() =>
                      setSelectedUserMinistries((prev) =>
                        prev.includes(m.name) ? prev.filter((x) => x !== m.name) : [...prev, m.name]
                      )
                    }
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold text-left transition-all ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                      <span className="truncate">{m.name}</span>
                    </span>
                    {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setUserToEditMinistries(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={selectedUserMinistries.length === 0 || processingId === userToEditMinistries.id}
                onClick={async () => {
                  await handleUpdateUserTeamOrMinistry(userToEditMinistries.id, {
                    ministry: formatMinistryList(selectedUserMinistries)
                  });
                  setUserToEditMinistries(null);
                }}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-indigo-700 disabled:opacity-50"
              >
                {processingId === userToEditMinistries.id ? 'Salvando...' : 'Salvar Vínculos'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE CADASTRO DE NOVO USUÁRIO (SOMENTE NOME, SENHA E NÍVEL) */}
      {/* ========================================================= */}
      {isCreateUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Cadastrar Novo Usuário</h3>
                  <p className="text-xs text-slate-500">Informe nome, senha e nível de acesso</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateUserModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              {createError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Maria Oliveira"
                  value={createFullName}
                  onChange={(e) => setCreateFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1">
                  Senha de Acesso *
                </label>
                <input
                  type="password"
                  required
                  placeholder="Digite a senha do usuário"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                  Nível de Acesso *
                </label>
                <div className="space-y-1.5">
                  {ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCreateRole(opt.value)}
                      className={`w-full rounded-xl border p-2.5 text-left transition-all flex items-center justify-between ${
                        createRole === opt.value
                          ? 'border-blue-500 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-black block">{opt.label}</span>
                        <span className="text-[10px] text-slate-500">{opt.desc}</span>
                      </div>
                      {createRole === opt.value && <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>

              {(createRole === 'lider_time' || createRole === 'volunteer') && (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                    Time *
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {TEAMS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setCreateTeam(t)}
                        className={`rounded-xl py-2 text-xs font-bold transition-all ${
                          createTeam === t
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(createRole === 'lider_ministerio' || createRole === 'volunteer') && (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                    Ministérios *
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ministryOptions.map((m) => {
                      const selected = createMinistries.includes(m.name);
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() =>
                            setCreateMinistries((prev) =>
                              prev.includes(m.name) ? prev.filter((x) => x !== m.name) : [...prev, m.name]
                            )
                          }
                          className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs font-bold text-left ${
                            selected ? 'border-blue-500 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          <span className="truncate">{m.name}</span>
                          {selected && <CheckCircle2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateUserModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreatingUser}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {isCreatingUser ? 'Cadastrando...' : 'Cadastrar e Aprovar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE ALTERAÇÃO DE NÍVEL DE ACESSO DO USUÁRIO */}
      {/* ========================================================= */}
      {userToChangeRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <ArrowRightLeft className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Alterar Nível de Acesso</h3>
                  <p className="text-xs text-slate-500">{userToChangeRole.full_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUserToChangeRole(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                {ROLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTargetNewRole(opt.value)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-all flex items-center justify-between ${
                      targetNewRole === opt.value
                        ? 'border-blue-500 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-black block">{opt.label}</span>
                      <span className="text-[10px] text-slate-500">{opt.desc}</span>
                    </div>
                    {targetNewRole === opt.value && <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />}
                  </button>
                ))}
              </div>

              {(targetNewRole === 'lider_time' || targetNewRole === 'volunteer') && (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                    Time *
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {TEAMS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTargetNewTeam(t)}
                        className={`rounded-xl py-2 text-xs font-bold transition-all ${
                          targetNewTeam === t
                            ? 'bg-blue-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(targetNewRole === 'lider_ministerio' || targetNewRole === 'volunteer') && (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                    Ministérios Vinculados *
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ministryOptions.map((m) => {
                      const selected = targetNewMinistries.includes(m.name);
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() =>
                            setTargetNewMinistries((prev) =>
                              prev.includes(m.name) ? prev.filter((x) => x !== m.name) : [...prev, m.name]
                            )
                          }
                          className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs font-bold text-left ${
                            selected ? 'border-indigo-500 bg-indigo-50 text-indigo-800' : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          <span className="truncate">{m.name}</span>
                          {selected && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                As permissões e abas visíveis deste usuário serão atualizadas automaticamente no banco de dados.
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setUserToChangeRole(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={processingId === userToChangeRole.id}
                  onClick={handleSaveRoleChange}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {processingId === userToChangeRole.id ? 'Atualizando...' : 'Salvar Novo Acesso'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
