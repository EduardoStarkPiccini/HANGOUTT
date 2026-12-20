'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { ContactType, DEFAULT_IGROUP_CITIES, ServiceVisitor } from '@/types/hangout';
import { CONTACT_TYPE_OPTIONS, normalizeContactType, parseContactTypes } from '@/lib/visitorRegion';
import { 
  Users, 
  Search, 
  Plus, 
  Share2, 
  Archive, 
  RotateCcw, 
  Trash2, 
  Edit3, 
  X, 
  ExternalLink, 
  Copy, 
  Check, 
  Loader2, 
  Sparkles, 
  AlertTriangle,
  MessageCircle,
  MapPin,
  Building2,
  CheckCircle2
} from 'lucide-react';

function sanitizeAgeInput(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly === '') return '';
  return digitsOnly.replace(/^0+(?=\d)/, '');
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const CUSTOM_CITY_OPTION = '__custom__';

interface VisitorsViewProps {
  isVolunteerPortal?: boolean;
}

export const VisitorsView: React.FC<VisitorsViewProps> = ({ isVolunteerPortal = false }) => {
  const { visitors, addVisitor, updateVisitor, archiveVisitor, deleteVisitor, services, volunteers } = useHangout();
  const { profile } = useAuth();

  const isVolunteer = profile?.role === 'volunteer';
  const isTeamLeader = profile?.role === 'lider_time';
  const isBaseLeader =
    profile?.role === 'lider_base' ||
    profile?.role === 'conselho' ||
    profile?.role === 'lider_ministerio';
  const todayDateStr = useMemo(() => getLocalTodayIso(), []);

  // Cidades disponíveis para região (sincronizado com iGrupos)
  const [availableCities, setAvailableCities] = useState<string[]>([...DEFAULT_IGROUP_CITIES]);

  useEffect(() => {
    fetch('/api/igroups')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.cities && Array.isArray(data.cities) && data.cities.length > 0) {
          setAvailableCities(data.cities);
        }
      })
      .catch(() => {});
  }, []);

  // Sub-abas: Ativos vs Arquivados
  const [activeSubTab, setActiveSubTab] = useState<'active' | 'archived'>('active');

  // Busca e filtro por tipo
  const [searchTerm, setSearchTerm] = useState('');
  const [contactTypeFilter, setContactTypeFilter] = useState<'all' | ContactType>('all');

  // Modais
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVisitor, setEditingVisitor] = useState<ServiceVisitor | null>(null);
  const [visitorToDelete, setVisitorToDelete] = useState<ServiceVisitor | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Compartilhamento da Captação (/ficha)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Form State (Nome completo, Telefone, Idade, Cidade, Bairro, Classificação e Data do Culto)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState<string>('');
  const [selectedCityOption, setSelectedCityOption] = useState<string>('');
  const [customCityInput, setCustomCityInput] = useState<string>('');
  const [neighborhood, setNeighborhood] = useState('');
  // Várias opções podem ser marcadas ao mesmo tempo (ex: visitante + aceitou Jesus)
  const [contactTypes, setContactTypes] = useState<ContactType[]>(['visitante']);
  const toggleContactType = (t: ContactType) =>
    setContactTypes((prev) => (prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : parseContactTypes([...prev, t])));
  const [visitDate, setVisitDate] = useState(() => getLocalTodayIso());

  // Abrir Modal para Criar
  const handleOpenCreateModal = () => {
    setEditingVisitor(null);
    setFullName('');
    setPhone('');
    setAge('');
    setSelectedCityOption('');
    setCustomCityInput('');
    setNeighborhood('');
    setContactTypes(['visitante']);
    setVisitDate(todayDateStr);
    setIsModalOpen(true);
  };

  // Abrir Modal para Editar
  const handleOpenEditModal = (visitor: ServiceVisitor) => {
    setEditingVisitor(visitor);
    setFullName(visitor.full_name);
    setPhone(visitor.phone || '');
    setAge(visitor.age ? String(visitor.age) : '');
    const visitorCity = visitor.city?.trim() || '';
    if (!visitorCity) {
      setSelectedCityOption('');
      setCustomCityInput('');
    } else {
      const match = availableCities.find((c) => c.toLowerCase() === visitorCity.toLowerCase());
      if (match) {
        setSelectedCityOption(match);
        setCustomCityInput('');
      } else {
        setSelectedCityOption(CUSTOM_CITY_OPTION);
        setCustomCityInput(visitorCity);
      }
    }
    setNeighborhood(visitor.neighborhood || '');
    setContactTypes(visitor.contact_types && visitor.contact_types.length > 0 ? visitor.contact_types : [normalizeContactType(visitor.contact_type)]);
    setVisitDate(visitor.visit_date || todayDateStr);
    setIsModalOpen(true);
  };

  // Submissão do Formulário de Captação de Contatos
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      alert('Informe o nome completo do contato.');
      return;
    }

    const resolvedCity =
      selectedCityOption === CUSTOM_CITY_OPTION
        ? customCityInput.trim()
        : selectedCityOption.trim();

    const finalVisitDate = isVolunteerPortal ? todayDateStr : (visitDate || todayDateStr);

    try {
      setIsSaving(true);

      if (editingVisitor) {
        await updateVisitor(editingVisitor.id, {
          full_name: fullName.trim(),
          phone: phone.trim() || undefined,
          age: age.trim() ? parseInt(age, 10) : undefined,
          city: resolvedCity || undefined,
          neighborhood: neighborhood.trim() || undefined,
          contact_type: contactTypes[0],
          contact_types: contactTypes,
          visit_date: finalVisitDate,
        });
      } else {
        let assignedServiceId: string | undefined;
        const matchingDateServ = services.find((s) =>
          (isTeamLeader || isVolunteer) && profile?.team
            ? s.serving_team === profile.team && s.service_date === finalVisitDate
            : s.service_date === finalVisitDate
        );
        if (matchingDateServ) {
          assignedServiceId = matchingDateServ.id;
        }

        const teamTag = (isTeamLeader || isVolunteer) && profile?.team ? `[${profile.team}]` : undefined;

        await addVisitor({
          full_name: fullName.trim(),
          phone: phone.trim() || undefined,
          age: age.trim() ? parseInt(age, 10) : undefined,
          city: resolvedCity || undefined,
          neighborhood: neighborhood.trim() || undefined,
          contact_type: contactTypes[0],
          contact_types: contactTypes,
          visit_date: finalVisitDate,
          contact_volunteer_name: profile?.full_name || undefined,
          notes: teamTag,
          accompanied: false,
          service_id: assignedServiceId,
          is_archived: false,
        });
      }

      setIsModalOpen(false);
      setEditingVisitor(null);
    } catch (err: any) {
      console.error(err);
      alert(err?.message ? `Erro ao salvar contato: ${err.message}` : 'Erro ao salvar contato.');
    } finally {
      setIsSaving(false);
    }
  };

  // Arquivar / Restaurar
  const handleToggleArchive = async (visitor: ServiceVisitor) => {
    try {
      const willArchive = !visitor.is_archived;
      await archiveVisitor(visitor.id, willArchive);
    } catch (err) {
      console.error('Erro ao alterar arquivamento:', err);
      alert('Erro ao alterar status de arquivamento.');
    }
  };

  // Excluir Definitivamente
  const handleConfirmDelete = async () => {
    if (!visitorToDelete) return;
    try {
      setIsDeleting(true);
      await deleteVisitor(visitorToDelete.id);
      setVisitorToDelete(null);
    } catch (err) {
      console.error('Erro ao excluir visitante:', err);
      alert('Erro ao excluir visitante.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Modal de Compartilhamento da Ficha (/ficha)
  const handleOpenShareModal = async () => {
    setIsShareModalOpen(true);
    setLinkCopied(false);

    try {
      await fetch('/api/shared/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'visitor_form',
          resourceId: 'global',
          title: 'Ficha de Visitantes Hangout',
          createdBy: profile?.id
        })
      });
    } catch (err) {
      console.error('Erro ao gerar link da ficha:', err);
    }
  };

  const handleCopyGeneratedLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/ficha`;
    navigator.clipboard.writeText(url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  // Filtragem dos Visitantes
  const { activeVisitors, archivedVisitors, filteredList } = useMemo(() => {
    const isRestrictedToTeam = (isTeamLeader || isVolunteer) && profile?.team;
    const userTeam = profile?.team;

    let baseVisitors = visitors;

    if (isRestrictedToTeam && userTeam) {
      const teamServiceIds = new Set(
        services.filter((s) => s.serving_team === userTeam).map((s) => s.id)
      );
      const teamServiceDates = new Set(
        services.filter((s) => s.serving_team === userTeam).map((s) => s.service_date)
      );
      const teamVolunteersNames = new Set(
        volunteers
          .filter((v) => v.team === userTeam)
          .map((v) => v.full_name.toLowerCase().trim())
      );

      baseVisitors = visitors.filter((v) => {
        if (v.service_id && teamServiceIds.has(v.service_id)) return true;
        if (v.visit_date && teamServiceDates.has(v.visit_date)) return true;
        if (v.contact_volunteer_name && teamVolunteersNames.has(v.contact_volunteer_name.toLowerCase().trim())) return true;
        if (v.contact_volunteer_name && profile?.full_name && v.contact_volunteer_name.toLowerCase().trim() === profile.full_name.toLowerCase().trim()) return true;
        if (v.notes && v.notes.includes(userTeam)) return true;
        return false;
      });
    }

    // No link do voluntário (/voluntario), exibe apenas registros não arquivados do dia atual
    if (isVolunteerPortal) {
      baseVisitors = baseVisitors.filter((v) => {
        if (v.is_archived) return false;
        const vDate = v.visit_date || (v.created_at ? v.created_at.slice(0, 10) : '');
        return vDate === todayDateStr;
      });
    }

    const active: ServiceVisitor[] = [];
    const archived: ServiceVisitor[] = [];

    baseVisitors.forEach((v) => {
      if (v.is_archived) {
        archived.push(v);
      } else {
        active.push(v);
      }
    });

    const targetList = isVolunteerPortal || activeSubTab === 'active' ? active : archived;

    const filtered = targetList.filter((v) => {
      if (contactTypeFilter !== 'all' && !(v.contact_types && v.contact_types.length > 0 ? v.contact_types : [normalizeContactType(v.contact_type)]).includes(contactTypeFilter)) {
        return false;
      }
      const q = searchTerm.toLowerCase();
      return (
        !q ||
        v.full_name.toLowerCase().includes(q) ||
        (v.phone && v.phone.toLowerCase().includes(q)) ||
        (v.city && v.city.toLowerCase().includes(q)) ||
        (v.neighborhood && v.neighborhood.toLowerCase().includes(q))
      );
    });

    return {
      activeVisitors: active,
      archivedVisitors: archived,
      filteredList: filtered
    };
  }, [visitors, activeSubTab, searchTerm, contactTypeFilter, isVolunteer, isTeamLeader, isVolunteerPortal, todayDateStr, profile, services, volunteers]);

  const getWhatsAppLink = (phoneStr?: string) => {
    if (!phoneStr) return null;
    const clean = phoneStr.replace(/\D/g, '');
    if (!clean) return null;
    const withCountry = clean.startsWith('55') ? clean : `55${clean}`;
    return `https://wa.me/${withCountry}`;
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">Captação de Contatos</h2>
            <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
              Cultos Hangout
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Visitantes, decisões por Jesus, batismos e reconciliações contabilizados automaticamente no culto da data
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleOpenShareModal}
            className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-95 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Compartilhar link público de captação de contatos (/ficha)"
          >
            <Share2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="hidden sm:inline">Compartilhar Captação</span>
            <span className="sm:hidden">Link</span>
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Contato</span>
          </button>
        </div>
      </div>

      {/* Alerta de Escopo do Voluntário e Líder de Time */}
      {(isVolunteer || isTeamLeader) && profile?.team && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 flex items-center gap-3 text-xs text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <Users className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="flex-1">
            <span className="font-bold">Acesso Vinculado ao {profile.team}: </span>
            <span>
              {isVolunteerPortal
                ? `Você está visualizando e cadastrando apenas os contatos captados hoje (${new Date(todayDateStr + 'T00:00:00').toLocaleDateString('pt-BR')}). Registros anteriores e arquivados ficam ocultos.`
                : 'Você está visualizando e gerenciando os contatos captados no seu time.'}
            </span>
          </div>
        </div>
      )}

      {/* Sub-abas: Ativos vs Arquivados (Arquivados oculto no link do voluntário) */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveSubTab('active')}
          className={`flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-bold transition-all ${
            isVolunteerPortal || activeSubTab === 'active'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>{isVolunteerPortal ? `Contatos de Hoje (${activeVisitors.length})` : `Ativos (${activeVisitors.length})`}</span>
        </button>

        {!isVolunteerPortal && (
          <button
            onClick={() => setActiveSubTab('archived')}
            className={`flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-bold transition-all ${
              activeSubTab === 'archived'
                ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-700'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            <Archive className="h-4 w-4" />
            <span>Arquivados ({archivedVisitors.length})</span>
          </button>
        )}
      </div>

      {/* Barra de Busca e Filtro por Classificação */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nome completo, telefone, cidade ou bairro..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setContactTypeFilter('all')}
            className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all ${
              contactTypeFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            Todos
          </button>
          {CONTACT_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setContactTypeFilter(opt.value)}
              className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all ${
                contactTypeFilter === opt.value
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {opt.emoji} {opt.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Grid de Cards de Contatos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredList.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400 bg-white dark:border-slate-700 dark:bg-slate-900">
            <Users className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">Nenhum contato encontrado</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isVolunteerPortal
                ? 'Nenhum contato captado hoje ainda. Clique em "+ Novo Contato" para registrar.'
                : activeSubTab === 'active'
                ? 'Clique em "+ Novo Contato" ou compartilhe o link de captação com a equipe.'
                : 'Não há registros arquivados.'}
            </p>
          </div>
        ) : (
          filteredList.map((v) => {
            const waLink = getWhatsAppLink(v.phone);
            const typeMeta = CONTACT_TYPE_OPTIONS.find((o) => o.value === normalizeContactType(v.contact_type)) || CONTACT_TYPE_OPTIONS[0];

            return (
              <div
                key={v.id}
                className={`flex flex-col justify-between rounded-3xl border p-5 shadow-xs transition-all hover:shadow-md bg-white dark:bg-slate-900 ${
                  v.is_archived ? 'border-slate-300 opacity-80 dark:border-slate-700' : 'border-slate-200/90 dark:border-slate-800'
                }`}
              >
                <div>
                  {/* Cabeçalho do Card */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="mb-1.5 flex flex-wrap gap-1">
                        {(v.contact_types && v.contact_types.length > 0 ? v.contact_types : [typeMeta.value]).map((t) => {
                          const tm = CONTACT_TYPE_OPTIONS.find((o) => o.value === t) || typeMeta;
                          return (
                            <span key={t} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${tm.badgeClass}`}>
                              <span>{tm.emoji}</span>
                              <span>{tm.label}</span>
                            </span>
                          );
                        })}
                      </div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">{v.full_name}</h3>
                      {v.age ? (
                        <span className="mt-0.5 inline-block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {v.age} anos
                        </span>
                      ) : null}
                    </div>

                    {/* Ações de Edição / Arquivar / Excluir */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditModal(v)}
                        title="Editar ficha"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>

                      {!isVolunteerPortal && (
                        <button
                          onClick={() => handleToggleArchive(v)}
                          title={v.is_archived ? 'Restaurar para ativos' : 'Arquivar ficha'}
                          className={`rounded-lg p-1.5 transition-colors ${
                            v.is_archived
                              ? 'text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/20'
                              : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {v.is_archived ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                        </button>
                      )}

                      {(isBaseLeader || isTeamLeader) && (
                        <button
                          onClick={() => setVisitorToDelete(v)}
                          title="Excluir ficha"
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-colors dark:hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Informações da Ficha: Telefone, Idade, Bairro */}
                  <div className="mt-4 space-y-2.5 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                    {/* Telefone / WhatsApp */}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Telefone:</span>
                      {v.phone ? (
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                          <span>{v.phone}</span>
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
                      ) : (
                        <span className="text-slate-400 italic">Não informado</span>
                      )}
                    </div>

                    {/* Idade */}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Idade:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {v.age ? `${v.age} anos` : <span className="text-slate-400 italic font-normal">Não informada</span>}
                      </span>
                    </div>

                    {/* Cidade / Região */}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-slate-400" />
                        Cidade:
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                        {v.city || <span className="text-slate-400 italic font-normal">Não informada</span>}
                      </span>
                    </div>

                    {/* Bairro */}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-slate-400" />
                        Bairro:
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                        {v.neighborhood || <span className="text-slate-400 italic font-normal">Não informado</span>}
                      </span>
                    </div>

                    {/* Status de Conexão com iGrupo */}
                    {(v.city || v.neighborhood || v.igrupo_contacted) && (
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">iGrupo:</span>
                        {v.igrupo_contacted ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>
                              Contato confirmado{v.igrupo_contacted_by ? ` (${v.igrupo_contacted_by})` : ''}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                            Aguardando contato
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer do Card com Timestamp */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
                  <span>Cadastrado em {new Date(v.created_at).toLocaleDateString('pt-BR')}</span>
                  {v.is_archived && (
                    <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md dark:bg-amber-500/20 dark:text-amber-300">
                      Arquivado
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL DE CADASTRO / EDIÇÃO DE CONTATO */}
      {/* ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm">
          <div className="flex max-h-[94vh] w-full max-w-lg flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:px-7 shrink-0 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">
                  {editingVisitor ? 'Editar Contato Captado' : 'Nova Captação de Contato'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Marque uma ou mais opções e preencha os dados abaixo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Formulário */}
            <form id="visitor-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-4">
              {/* Classificação do Contato */}
              <div>
                <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 block mb-2">
                  Classificação no Culto * <span className="normal-case font-medium text-slate-500">(pode marcar mais de uma)</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CONTACT_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleContactType(opt.value)}
                      aria-pressed={contactTypes.includes(opt.value)}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-bold transition-all ${
                        contactTypes.includes(opt.value)
                          ? opt.activeClass
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span>{opt.emoji}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 1. Nome Completo */}
              <div>
                <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Nome Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Gabriela Duarte Silva"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              {/* 2. Telefone e Data do Culto */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Telefone / WhatsApp</label>
                  <input
                    type="tel"
                    placeholder="(00) 00000-0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Data do Culto *</label>
                  <input
                    type="date"
                    required
                    disabled={isVolunteerPortal}
                    value={isVolunteerPortal ? todayDateStr : visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className={`mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white ${
                      isVolunteerPortal ? 'opacity-70 cursor-not-allowed' : ''
                    }`}
                  />
                </div>
              </div>

              {/* 3. Idade / Cidade / Bairro */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Idade</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Ex: 23"
                    value={age}
                    onChange={(e) => setAge(sanitizeAgeInput(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Cidade / Região</label>
                  <select
                    value={selectedCityOption}
                    onChange={(e) => setSelectedCityOption(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-bold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">Selecione a cidade</option>
                    {availableCities.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value={CUSTOM_CITY_OPTION}>+ Outra cidade...</option>
                  </select>
                </div>
              </div>

              {selectedCityOption === CUSTOM_CITY_OPTION && (
                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Nome da Cidade</label>
                  <input
                    type="text"
                    placeholder="Ex: Canoas"
                    value={customCityInput}
                    onChange={(e) => setCustomCityInput(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Bairro</label>
                <input
                  type="text"
                  placeholder="Ex: Eunice Nova"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
              </div>
            </form>

            {/* Rodapé Fixo */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-4 sm:px-7 bg-slate-50 shrink-0 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-white transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="visitor-form"
                disabled={isSaving}
                className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95"
              >
                {isSaving ? 'Salvando...' : editingVisitor ? 'Salvar Alterações' : 'Salvar Contato'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {/* ========================================================= */}
      {visitorToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 mb-4 dark:bg-rose-500/20 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">Excluir Contato</h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Tem certeza que deseja excluir o registro de <strong>{visitorToDelete.full_name}</strong>?
              A contagem do culto daquela data será recalculada automaticamente.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setVisitorToDelete(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-rose-600/30 hover:bg-rose-700 disabled:opacity-50"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Excluir Definitivamente</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE COMPARTILHAMENTO DA FICHA (/ficha) */}
      {/* ========================================================= */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden dark:bg-slate-900 dark:border-slate-800">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">Captação Pública de Contatos</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Link rápido para voluntários em recepção</p>
                </div>
              </div>
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Conteúdo */}
            <div className="p-6 space-y-5">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Link Direto de Captação (/ficha)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== 'undefined' ? `${window.location.origin}/ficha` : ''}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-3 text-xs font-mono font-medium text-slate-700 select-all focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <button
                    onClick={handleCopyGeneratedLink}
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
                    const url = `${window.location.origin}/ficha`;
                    window.open(url, '_blank');
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ExternalLink className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  <span>Abrir Ficha</span>
                </button>

                <button
                  onClick={() => {
                    const url = `${window.location.origin}/ficha`;
                    const text = encodeURIComponent(`Ficha Oficial de Visitantes Hangout:\n${url}`);
                    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition-colors dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Compartilhar WhatsApp</span>
                </button>
              </div>

              <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-blue-900 leading-relaxed dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                <p className="font-bold flex items-center gap-1.5 text-blue-950 dark:text-blue-300 mb-1">
                  <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Acesso Rápido para a Equipe
                </p>
                <p className="text-slate-600 dark:text-slate-300 text-[11px]">
                  Os voluntários da recepção podem acessar este link direto em seus celulares para cadastrar visitantes em tempo real durante os cultos.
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
