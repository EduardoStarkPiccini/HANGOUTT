'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { DEFAULT_IGROUP_CITIES, IGroup, ServiceVisitor } from '@/types/hangout';
import { isNeighborhoodMatch, normalizeRegionText } from '@/lib/visitorRegion';
import {
  MapPin,
  Users,
  Search,
  Plus,
  Edit3,
  Trash2,
  X,
  Loader2,
  AlertTriangle,
  MessageCircle,
  Clock,
  Building2,
  CheckCircle2,
  FileText,
  Share2,
  Copy,
  Check,
  ExternalLink,
  Sparkles
} from 'lucide-react';

const CUSTOM_CITY_OPTION = '__custom__';

function getWhatsAppLink(phoneStr?: string): string | null {
  if (!phoneStr) return null;
  const clean = phoneStr.replace(/\D/g, '');
  if (clean.length < 8) return null;
  const withCountry = clean.startsWith('55') ? clean : `55${clean}`;
  return `https://wa.me/${withCountry}`;
}

interface IGroupsViewProps {
  isPublicLink?: boolean;
  /** Chave do link oficial (/igrupos?k=...) enviada nas chamadas do portal público */
  portalKey?: string;
}

export const IGroupsView: React.FC<IGroupsViewProps> = ({ isPublicLink = false, portalKey = '' }) => {
  const { profile } = useAuth();

  const isTeamLeaderBlocked =
    !isPublicLink && (profile?.role === 'lider_time' || profile?.role === 'volunteer');

  const canManage =
    isPublicLink ||
    profile?.role === 'lider_base' ||
    profile?.role === 'conselho' ||
    profile?.role === 'lider_ministerio';

  const canDelete =
    !isPublicLink &&
    (profile?.role === 'lider_base' ||
      profile?.role === 'conselho' ||
      profile?.role === 'lider_ministerio');

  const apiRequest = useCallback(async (url: string, init?: RequestInit) => {
    if (isPublicLink) {
      const headers = new Headers(init?.headers);
      if (portalKey) headers.set('x-igrupos-key', portalKey);
      return fetch(url, { ...init, headers });
    }
    const { authFetch } = await import('@/lib/supabase/authFetch');
    return authFetch(url, init);
  }, [isPublicLink, portalKey]);

  const [groups, setGroups] = useState<IGroup[]>([]);
  const [visitors, setVisitors] = useState<ServiceVisitor[]>([]);
  const [cities, setCities] = useState<string[]>([...DEFAULT_IGROUP_CITIES]);
  const [activeCityTab, setActiveCityTab] = useState<string>(DEFAULT_IGROUP_CITIES[0]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmingVisitorId, setConfirmingVisitorId] = useState<string | null>(null);
  const [showContactedCityVisitors, setShowContactedCityVisitors] = useState(false);

  // Modal de Criar / Editar iGrupo
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<IGroup | null>(null);
  const [leaders, setLeaders] = useState('');
  const [selectedCityOption, setSelectedCityOption] = useState<string>(DEFAULT_IGROUP_CITIES[0]);
  const [customCityInput, setCustomCityInput] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [meetingDay, setMeetingDay] = useState('');
  const [meetingTime, setMeetingTime] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  // Bairros vizinhos atendidos (separados por vírgula)
  const [nearbyInput, setNearbyInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Modal de Nova Cidade
  const [isCityModalOpen, setIsCityModalOpen] = useState(false);
  const [newCityName, setNewCityName] = useState('');
  const [isSavingCity, setIsSavingCity] = useState(false);

  // Modal de Confirmação de Exclusão
  const [groupToDelete, setGroupToDelete] = useState<IGroup | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Compartilhamento do Link Público (/igrupos)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Link oficial do portal com a chave secreta (só a liderança logada consegue buscar)
  const [shareUrl, setShareUrl] = useState<string>('');
  const [shareError, setShareError] = useState<string | null>(null);
  useEffect(() => {
    if (!isShareModalOpen || isPublicLink || typeof window === 'undefined') return;
    (async () => {
      try {
        setShareError(null);
        const res = await apiRequest('/api/igroups/portal-key', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || !json.key) {
          setShareUrl('');
          setShareError(json.error || 'Não foi possível gerar o link.');
          return;
        }
        setShareUrl(`${window.location.origin}/igrupos?k=${encodeURIComponent(json.key)}`);
      } catch {
        setShareError('Erro de conexão ao gerar o link.');
      }
    })();
  }, [isShareModalOpen, isPublicLink, apiRequest]);

  const handleCopyShareLink = () => {
    if (typeof window === 'undefined' || !shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  const showFeedback = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchIGroups = useCallback(async () => {
    if (isTeamLeaderBlocked) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg(null);
      const [groupsRes, visitorsRes] = await Promise.all([
        apiRequest('/api/igroups', { cache: 'no-store' }),
        apiRequest('/api/igroups/visitors', { cache: 'no-store' }).catch(() => null),
      ]);
      const data = await groupsRes.json();
      if (!groupsRes.ok) {
        throw new Error(data.error || 'Erro ao carregar iGrupos.');
      }
      setGroups(data.groups || []);
      const fetchedCities: string[] =
        Array.isArray(data.cities) && data.cities.length > 0
          ? data.cities
          : [...DEFAULT_IGROUP_CITIES];
      setCities(fetchedCities);

      if (visitorsRes && visitorsRes.ok) {
        const visData = await visitorsRes.json();
        setVisitors(visData.visitors || []);
      } else if (visitorsRes && visitorsRes.status === 403 && isPublicLink) {
        setErrorMsg('Este link dos iGrupos não é mais válido. Peça o link atualizado para a liderança do Hangout.');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao conectar com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [apiRequest, isTeamLeaderBlocked, isPublicLink]);

  useEffect(() => {
    fetchIGroups();
  }, [fetchIGroups]);

  const handleConfirmVisitorContact = async (
    visitor: ServiceVisitor,
    contacted: boolean,
    group?: IGroup
  ) => {
    try {
      setConfirmingVisitorId(visitor.id);
      const contactedBy = group
        ? `iGrupo ${group.leaders}`
        : profile?.full_name && profile.full_name !== 'Liderança iGrupos'
        ? profile.full_name
        : `iGrupo (${visitor.city || activeCityTab})`;

      const res = await apiRequest('/api/igroups/visitors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: visitor.id,
          contacted,
          contactedBy: contacted ? contactedBy : undefined,
          groupId: contacted ? group?.id : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao confirmar contato.');
      }

      setVisitors((prev) =>
        prev.map((v) => (v.id === visitor.id ? data.visitor : v))
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('hangout-visitors-updated'));
      }
      showFeedback(
        contacted
          ? `Contato com ${visitor.full_name} confirmado!`
          : `Confirmação de contato removida para ${visitor.full_name}.`
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar status de contato.');
    } finally {
      setConfirmingVisitorId(null);
    }
  };

  const countsByCity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of cities) {
      counts[normalizeRegionText(c)] = 0;
    }
    for (const g of groups) {
      const key = normalizeRegionText(g.city);
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [cities, groups]);

  const pendingVisitorsByCity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of cities) {
      counts[normalizeRegionText(c)] = 0;
    }
    for (const v of visitors) {
      if (v.igrupo_contacted) continue;
      const cityKey = normalizeRegionText(v.city);
      if (cityKey) {
        counts[cityKey] = (counts[cityKey] || 0) + 1;
      }
    }
    return counts;
  }, [cities, visitors]);

  // Conecta visitantes aos iGrupos pelo bairro e cidade, e separa os que são apenas da cidade
  const { groupMatchedVisitors, groupNearbyVisitorIds, cityScopeVisitors } = useMemo(() => {
    const matchedMap: Record<string, ServiceVisitor[]> = {};
    const nearbyIds: Record<string, Set<string>> = {};
    for (const g of groups) {
      nearbyIds[g.id] = new Set();
      matchedMap[g.id] = [];
    }

    const matchedVisitorIds = new Set<string>();

    for (const v of visitors) {
      const vCityNorm = normalizeRegionText(v.city);
      if (!vCityNorm) continue;

      // 1. Se já foi confirmado por um iGrupo específico, mantém vinculado a ele
      if (v.igrupo_contacted_group_id && matchedMap[v.igrupo_contacted_group_id]) {
        matchedMap[v.igrupo_contacted_group_id].push(v);
        matchedVisitorIds.add(v.id);
        continue;
      }

      // 2. Match por cidade + bairro exato; só usa bairro próximo quando nenhum iGrupo tem o bairro exato
      let matchedAnyGroup = false;
      const sameCityGroups = groups.filter((g) => normalizeRegionText(g.city) === vCityNorm);
      const exactGroups = sameCityGroups.filter((g) => isNeighborhoodMatch(v.neighborhood, g.neighborhood));
      if (exactGroups.length > 0) {
        for (const g of exactGroups) matchedMap[g.id].push(v);
        matchedAnyGroup = true;
      } else {
        for (const g of sameCityGroups) {
          if ((g.nearby_neighborhoods || []).some((nb) => isNeighborhoodMatch(v.neighborhood, nb))) {
            matchedMap[g.id].push(v);
            nearbyIds[g.id].add(v.id);
            matchedAnyGroup = true;
          }
        }
      }

      if (matchedAnyGroup) {
        matchedVisitorIds.add(v.id);
      }
    }

    // Visitantes da aba/cidade atual que não casaram com um bairro específico (ex: só cidade, ou bairro sem iGrupo específico)
    const activeCityNorm = normalizeRegionText(activeCityTab);
    const inActiveCity = visitors.filter((v) => {
      const vCityNorm = normalizeRegionText(v.city);
      if (!vCityNorm) return false;
      if (activeCityTab === 'all') return !matchedVisitorIds.has(v.id);
      return vCityNorm === activeCityNorm && !matchedVisitorIds.has(v.id);
    });

    return {
      groupMatchedVisitors: matchedMap,
      groupNearbyVisitorIds: nearbyIds,
      cityScopeVisitors: inActiveCity,
    };
  }, [groups, visitors, activeCityTab]);

  const filteredGroups = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return groups.filter((g) => {
      const matchesCity =
        activeCityTab === 'all' ||
        normalizeRegionText(g.city) === normalizeRegionText(activeCityTab);
      if (!matchesCity) return false;
      if (!q) return true;
      const matchedVis = groupMatchedVisitors[g.id] || [];
      const visMatch = matchedVis.some(
        (v) =>
          v.full_name.toLowerCase().includes(q) ||
          (v.neighborhood && v.neighborhood.toLowerCase().includes(q))
      );
      return (
        visMatch ||
        g.leaders.toLowerCase().includes(q) ||
        g.neighborhood.toLowerCase().includes(q) ||
        g.city.toLowerCase().includes(q) ||
        (g.meeting_day && g.meeting_day.toLowerCase().includes(q)) ||
        (g.phone && g.phone.toLowerCase().includes(q)) ||
        (g.notes && g.notes.toLowerCase().includes(q))
      );
    });
  }, [groups, activeCityTab, searchTerm, groupMatchedVisitors]);

  const handleOpenCreateModal = (preselectedCity?: string) => {
    setEditingGroup(null);
    setLeaders('');
    const fallbackCity =
      preselectedCity && preselectedCity !== 'all'
        ? preselectedCity
        : activeCityTab !== 'all'
        ? activeCityTab
        : cities[0] || DEFAULT_IGROUP_CITIES[0];
    setSelectedCityOption(fallbackCity);
    setCustomCityInput('');
    setNeighborhood('');
    setMeetingDay('');
    setMeetingTime('');
    setPhone('');
    setNotes('');
    setNearbyInput('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (group: IGroup) => {
    setEditingGroup(group);
    setLeaders(group.leaders);
    const matchingCity = cities.find(
      (c) => c.toLowerCase() === group.city.trim().toLowerCase()
    );
    if (matchingCity) {
      setSelectedCityOption(matchingCity);
      setCustomCityInput('');
    } else {
      setSelectedCityOption(CUSTOM_CITY_OPTION);
      setCustomCityInput(group.city);
    }
    setNeighborhood(group.neighborhood);
    setMeetingDay(group.meeting_day || '');
    setMeetingTime(group.meeting_time || '');
    setPhone(group.phone || '');
    setNotes(group.notes || '');
    setNearbyInput((group.nearby_neighborhoods || []).join(', '));
    setIsModalOpen(true);
  };

  const handleSubmitGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCity =
      selectedCityOption === CUSTOM_CITY_OPTION
        ? customCityInput.trim()
        : selectedCityOption.trim();

    if (!leaders.trim()) {
      alert('Informe o nome dos líderes do iGrupo.');
      return;
    }
    if (!resolvedCity) {
      alert('Informe a cidade do iGrupo.');
      return;
    }
    if (!neighborhood.trim()) {
      alert('Informe o bairro do iGrupo.');
      return;
    }

    try {
      setIsSaving(true);
      if (editingGroup) {
        const res = await apiRequest('/api/igroups', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingGroup.id,
            leaders: leaders.trim(),
            city: resolvedCity,
            neighborhood: neighborhood.trim(),
            meeting_day: meetingDay.trim(),
            meeting_time: meetingTime.trim(),
            phone: phone.trim(),
            notes: notes.trim(),
            nearby_neighborhoods: nearbyInput,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao atualizar iGrupo.');
        showFeedback(`Ficha do iGrupo (${leaders.trim()}) atualizada com sucesso!`);
      } else {
        const res = await apiRequest('/api/igroups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            leaders: leaders.trim(),
            city: resolvedCity,
            neighborhood: neighborhood.trim(),
            meeting_day: meetingDay.trim(),
            meeting_time: meetingTime.trim(),
            phone: phone.trim(),
            notes: notes.trim(),
            nearby_neighborhoods: nearbyInput,
            created_by: profile?.id,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao cadastrar iGrupo.');
        showFeedback(`iGrupo (${leaders.trim()}) cadastrado em ${resolvedCity}!`);
      }

      setIsModalOpen(false);
      setEditingGroup(null);
      await fetchIGroups();
      setActiveCityTab(resolvedCity);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao salvar ficha do iGrupo.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCityName.trim();
    if (!trimmed) {
      alert('Informe o nome da cidade.');
      return;
    }

    try {
      setIsSavingCity(true);
      const res = await apiRequest('/api/igroups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_city',
          city: trimmed,
          created_by: profile?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao cadastrar cidade.');

      setIsCityModalOpen(false);
      setNewCityName('');
      await fetchIGroups();
      setActiveCityTab(trimmed);
      showFeedback(`Aba da cidade ${trimmed} adicionada!`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao adicionar cidade.');
    } finally {
      setIsSavingCity(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!groupToDelete) return;
    try {
      setIsDeleting(true);
      const res = await apiRequest(`/api/igroups?id=${encodeURIComponent(groupToDelete.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir iGrupo.');

      showFeedback(`iGrupo (${groupToDelete.leaders}) removido.`);
      setGroupToDelete(null);
      await fetchIGroups();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao excluir iGrupo.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (isTeamLeaderBlocked) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">Acesso Restrito</h3>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          O acesso aos iGrupos não está habilitado para Voluntários e Líderes de Time.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">iGrupos</h2>
            <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
              Por Cidade
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Fichas dos iGrupos separadas por cidade com nome dos líderes e bairro
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5">
            {!isPublicLink && (
              <button
                onClick={() => {
                  setLinkCopied(false);
                  setIsShareModalOpen(true);
                }}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-95 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Compartilhar link exclusivo para preencher iGrupos (/igrupos)"
              >
                <Share2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span className="hidden sm:inline">Compartilhar Link</span>
                <span className="sm:hidden">Link</span>
              </button>
            )}

            <button
              onClick={() => {
                setNewCityName('');
                setIsCityModalOpen(true);
              }}
              className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-95 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Nova Cidade</span>
            </button>

            <button
              onClick={() => handleOpenCreateModal()}
              className="flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 active:scale-95 transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>Novo iGrupo</span>
            </button>
          </div>
        )}
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl p-4 text-xs font-bold transition-all shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30'
              : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-bold text-rose-800 dark:bg-rose-500/20 dark:border-rose-500/30 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Abas internas por Cidade */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
        {cities.map((city) => {
          const normCity = normalizeRegionText(city);
          const isActive = normalizeRegionText(activeCityTab) === normCity;
          const count = countsByCity[normCity] || 0;
          const pendingVisCount = pendingVisitorsByCity[normCity] || 0;
          return (
            <button
              key={city}
              onClick={() => setActiveCityTab(city)}
              className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{city}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {count}
              </span>
              {pendingVisCount > 0 && (
                <span
                  title={`${pendingVisCount} visitante(s) de ${city} aguardando contato`}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    isActive
                      ? 'bg-amber-300 text-slate-950'
                      : 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30'
                  }`}
                >
                  {pendingVisCount} vis.
                </span>
              )}
            </button>
          );
        })}

        <button
          onClick={() => setActiveCityTab('all')}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 ${
            activeCityTab === 'all'
              ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-700'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Todas ({groups.length})</span>
        </button>
      </div>

      {/* Barra de Busca */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={
              activeCityTab === 'all'
                ? 'Buscar por líderes, bairro, cidade ou visitante...'
                : `Buscar iGrupo ou visitante em ${activeCityTab} por líderes ou bairro...`
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>
      </div>

      {/* Painel de Visitantes da Cidade (sem bairro específico ou sem iGrupo específico naquele bairro) */}
      {!loading && cityScopeVisitors.length > 0 && (() => {
        const pendingCityVis = cityScopeVisitors.filter((v) => !v.igrupo_contacted);
        const contactedCityVis = cityScopeVisitors.filter((v) => v.igrupo_contacted);
        const visibleCityVis = showContactedCityVisitors ? cityScopeVisitors : pendingCityVis;

        if (pendingCityVis.length === 0 && !showContactedCityVisitors) {
          return (
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 flex items-center justify-between gap-2 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Todos os visitantes gerais de <strong>{activeCityTab === 'all' ? 'todas as cidades' : activeCityTab}</strong> ({contactedCityVis.length}) já tiveram o contato confirmado.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowContactedCityVisitors(true)}
                className="font-bold text-emerald-700 hover:underline dark:text-emerald-300 shrink-0"
              >
                Ver contatados
              </button>
            </div>
          );
        }

        return (
          <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 shadow-xs dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <Users className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    {activeCityTab === 'all'
                      ? 'Visitantes por Região para iGrupos entrarem em contato'
                      : `Visitantes de ${activeCityTab} para um iGrupo entrar em contato`}
                  </span>
                </h3>
                <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                  Visitantes desta cidade aguardando contato de um iGrupo da região. Confirme após entrar em contato.
                </p>
              </div>

              {contactedCityVis.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowContactedCityVisitors((prev) => !prev)}
                  className="self-start sm:self-auto rounded-xl border border-amber-300 bg-white/80 px-3 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-white transition-colors dark:border-amber-500/40 dark:bg-slate-900/60 dark:text-amber-200"
                >
                  {showContactedCityVisitors
                    ? 'Ocultar já contatados'
                    : `Ver já contatados (${contactedCityVis.length})`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleCityVis.map((v) => {
                const vWaLink = getWhatsAppLink(v.phone);
                const isUpdating = confirmingVisitorId === v.id;
                return (
                  <div
                    key={v.id}
                    className={`rounded-2xl border p-3.5 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3 ${
                      v.igrupo_contacted
                        ? 'border-emerald-200 dark:border-emerald-500/30'
                        : 'border-amber-200/90 dark:border-amber-500/30'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-black text-slate-900 dark:text-white">{v.full_name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="h-3 w-3 text-blue-500 shrink-0" />
                            <span>
                              {v.city}
                              {v.neighborhood ? ` • ${v.neighborhood}` : ' (sem bairro especificado)'}
                            </span>
                          </p>
                        </div>
                        {v.igrupo_contacted ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            ✓ Contatado
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            Pendente
                          </span>
                        )}
                      </div>

                      {v.phone && (
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="font-bold text-slate-700 dark:text-slate-300">{v.phone}</span>
                          {vWaLink && (
                            <a
                              href={vWaLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:text-emerald-300"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      {v.igrupo_contacted ? (
                        <>
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                            {v.igrupo_contacted_by ? `Por: ${v.igrupo_contacted_by}` : 'Contato confirmado'}
                          </span>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleConfirmVisitorContact(v, false)}
                            className="text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                          >
                            {isUpdating ? 'Salvando...' : 'Desfazer'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleConfirmVisitorContact(v, true)}
                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 px-3 text-[11px] font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all disabled:opacity-50"
                        >
                          {isUpdating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Confirmar Contato</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Conteúdo da Aba da Cidade */}
      {loading ? (
        <div className="py-16 text-center text-slate-400">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-2 text-xs font-bold">Carregando fichas de iGrupos...</p>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400 bg-white dark:border-slate-700 dark:bg-slate-900">
          <MapPin className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
            {activeCityTab === 'all'
              ? 'Nenhum iGrupo cadastrado ainda'
              : `Nenhum iGrupo cadastrado em ${activeCityTab}`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Cadastre o nome dos líderes e o bairro para exibir as fichas desta cidade.
          </p>
          {canManage && (
            <button
              onClick={() => handleOpenCreateModal(activeCityTab)}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>
                {activeCityTab === 'all'
                  ? 'Cadastrar Novo iGrupo'
                  : `Cadastrar iGrupo em ${activeCityTab}`}
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGroups.map((g) => {
            const waLink = getWhatsAppLink(g.phone);
            const matchedVisitors = groupMatchedVisitors[g.id] || [];
            const pendingMatched = matchedVisitors.filter((v) => !v.igrupo_contacted);
            return (
              <div
                key={g.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  {/* Cabeçalho da Ficha do iGrupo */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200/80 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30">
                          <MapPin className="h-3 w-3" />
                          <span>iGrupo • {g.city}</span>
                        </span>
                        {pendingMatched.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                            {pendingMatched.length} visitante{pendingMatched.length > 1 ? 's' : ''} para contato
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-black text-slate-900 dark:text-white leading-snug">
                        {g.leaders}
                      </h3>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleOpenEditModal(g)}
                          title="Editar ficha do iGrupo"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>

                        {canDelete && (
                          <button
                            onClick={() => setGroupToDelete(g)}
                            title="Excluir ficha do iGrupo"
                            className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-colors dark:hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Informações da Ficha */}
                  <div className="mt-4 space-y-2.5 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Líderes:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                        {g.leaders}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Cidade:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                        {g.city}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Bairro:</span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>{g.neighborhood}</span>
                      </span>
                    </div>

                    {g.nearby_neighborhoods && g.nearby_neighborhoods.length > 0 && (
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">Atende também:</span>
                        <span className="text-right font-semibold text-slate-700 dark:text-slate-300">
                          {g.nearby_neighborhoods.join(', ')}
                        </span>
                      </div>
                    )}

                    {(g.meeting_day || g.meeting_time) && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>Encontro:</span>
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                          {[g.meeting_day, g.meeting_time].filter(Boolean).join(' • ')}
                        </span>
                      </div>
                    )}

                    {g.phone && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">Contato:</span>
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                          <span>{g.phone}</span>
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noreferrer"
                              title="Abrir WhatsApp"
                              className="rounded-md bg-emerald-50 p-1 text-emerald-600 hover:bg-emerald-100 transition-colors dark:bg-emerald-500/20 dark:text-emerald-400 dark:hover:bg-emerald-500/30"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {g.notes && (
                      <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300 flex items-start gap-1.5">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                        <span>{g.notes}</span>
                      </div>
                    )}
                  </div>

                  {/* Visitantes conectados a este iGrupo (mesma cidade e bairro) */}
                  {matchedVisitors.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <p className="text-[11px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" />
                        <span>Visitantes deste bairro e próximos ({matchedVisitors.length})</span>
                      </p>

                      <div className="space-y-2">
                        {matchedVisitors.map((v) => {
                          const vWa = getWhatsAppLink(v.phone);
                          const isUpdating = confirmingVisitorId === v.id;
                          return (
                            <div
                              key={v.id}
                              className={`rounded-2xl border p-2.5 text-xs ${
                                v.igrupo_contacted
                                  ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                                  : 'border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 dark:text-white truncate">
                                    {v.full_name}
                                  </p>
                                  <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                                    {v.city}
                                    {v.neighborhood ? ` • ${v.neighborhood}` : ''}
                                    {groupNearbyVisitorIds[g.id]?.has(v.id) ? ' (bairro próximo)' : ''}
                                    {v.phone ? ` • ${v.phone}` : ''}
                                  </p>
                                </div>

                                {vWa && (
                                  <a
                                    href={vWa}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Chamar visitante no WhatsApp"
                                    className="shrink-0 rounded-lg bg-emerald-600/15 p-1.5 text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                  </a>
                                )}
                              </div>

                              <div className="mt-2 flex items-center justify-between gap-2">
                                {v.igrupo_contacted ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      <span>Já entrado em contato</span>
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => handleConfirmVisitorContact(v, false, g)}
                                      className="text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                    >
                                      {isUpdating ? '...' : 'Desfazer'}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleConfirmVisitorContact(v, true, g)}
                                    className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-1.5 px-3 text-[11px] font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all disabled:opacity-50"
                                  >
                                    {isUpdating ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5" />
                                    )}
                                    <span>Confirmar Contato</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Criar / Editar Ficha de iGrupo */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    {editingGroup ? 'Editar Ficha do iGrupo' : 'Cadastrar Novo iGrupo'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Informe o nome dos líderes, a cidade e o bairro
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitGroup} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Nome dos Líderes *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: João e Júlia"
                  value={leaders}
                  onChange={(e) => setLeaders(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Cidade *
                  </label>
                  <select
                    value={selectedCityOption}
                    onChange={(e) => setSelectedCityOption(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value={CUSTOM_CITY_OPTION}>+ Outra cidade...</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Bairro *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Vila City"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Bairros próximos atendidos (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Centro, Parque dos Anjos"
                  value={nearbyInput}
                  onChange={(e) => setNearbyInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                  Separe por vírgula. Visitantes desses bairros também são encaminhados para este iGrupo.
                </p>
              </div>

              {selectedCityOption === CUSTOM_CITY_OPTION && (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Nome da Nova Cidade *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Canoas"
                    value={customCityInput}
                    onChange={(e) => setCustomCityInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Dia (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Quinta-feira"
                    value={meetingDay}
                    onChange={(e) => setMeetingDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                    Horário (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 20:00"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Telefone / WhatsApp dos Líderes (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: (51) 99999-9999"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Referência / Observações (Opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Próximo à praça central..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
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
                  disabled={isSaving}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingGroup ? 'Atualizar Ficha' : 'Salvar iGrupo'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Nova Cidade */}
      {isCityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    Adicionar Nova Cidade
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cria uma nova aba de cidade dentro de iGrupos
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCityModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCity} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
                  Nome da Cidade *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Canoas"
                  value={newCityName}
                  onChange={(e) => setNewCityName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCityModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingCity}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSavingCity && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Criar Aba da Cidade</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {groupToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 mb-4 dark:bg-rose-500/20 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>

            <h3 className="font-black text-slate-900 dark:text-white text-lg">Excluir Ficha de iGrupo</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Tem certeza que deseja excluir o iGrupo de <strong>{groupToDelete.leaders}</strong> ({groupToDelete.city} • {groupToDelete.neighborhood})? Essa ação não pode ser desfeita.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setGroupToDelete(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-rose-600/30 hover:bg-rose-700 disabled:opacity-50"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Excluir iGrupo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Compartilhamento do Link Público (/igrupos) */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden dark:bg-slate-900 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">Link Exclusivo de iGrupos</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Link direto para preencher somente dados dos iGrupos
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Link Direto (/igrupos)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl || (shareError ? shareError : 'Gerando link...')}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-3 text-xs font-mono font-medium text-slate-700 select-all focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <button
                    onClick={handleCopyShareLink}
                    className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 shadow-xs ${
                      linkCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95'
                    }`}
                  >
                    {linkCopied ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  onClick={() => {
                    if (!shareUrl) return;
                    window.open(shareUrl, '_blank');
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ExternalLink className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  <span>Abrir Portal</span>
                </button>

                <button
                  onClick={() => {
                    if (!shareUrl) return;
                    const url = shareUrl;
                    const text = encodeURIComponent(`Link para preencher os dados dos iGrupos Hangout:\n${url}`);
                    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition-colors dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Enviar no WhatsApp</span>
                </button>
              </div>

              <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-blue-900 leading-relaxed dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                <p className="font-bold flex items-center gap-1.5 text-blue-950 dark:text-blue-300 mb-1">
                  <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Acesso Exclusivo aos iGrupos
                </p>
                <p className="text-slate-600 dark:text-slate-300 text-[11px]">
                  Quem abrir este link terá acesso somente à parte de iGrupos (cidades, líderes, bairros e visitantes para contato), sem acessar outras abas do sistema. Compartilhe só com os líderes de iGrupo.
                </p>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-4 flex justify-end dark:border-slate-800 dark:bg-slate-950/60">
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
