'use client';

import { servicePresence } from '@/lib/servicePresence';
import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LabelList } from 'recharts';
import React, { useState, useEffect, useMemo } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { Service } from '@/types/hangout';
import { OFFICIAL_MINISTRIES, PERIOD_MONTHS } from '@/lib/supabase/service';
import { authFetch } from '@/lib/supabase/authFetch';
import { HangoutCloudIcon } from '@/components/ui/HangoutCloudIcon';
import type { DashboardHighlight } from '@/app/api/dashboard/highlights/route';
import {
  Calendar,
  Plus,
  Search,
  Filter,
  Users,
  Building2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Share2,
  Copy,
  ExternalLink,
  Check,
  Loader2,
  AlertTriangle,
  Trash2,
  Edit3,
  Mic,
  TrendingUp,
  TrendingDown,
  X,
  Layers,
  Link2,
  Heart,
  Droplets,
  Bird,
  CheckCircle2,
  BarChart2,
  Save,
  RotateCcw,
  Minus
} from 'lucide-react';

const TEAMS_LIST = ['Time 1', 'Time 2', 'Time 3', 'Time 4'];
const SERVICE_FORM_MINISTRIES = OFFICIAL_MINISTRIES.filter((m) => m.name !== 'Ministração');

function getServiceTotalVolunteers(service: Service): number {
  const breakdown = service.ministry_breakdown || {};
  const breakdownSum = Object.entries(breakdown).reduce((acc, [key, val]) => {
    if (key === 'Ministração') return acc;
    return acc + (Number(val?.count) || 0);
  }, 0);
  const hasPreacher = Boolean(service.preacher_name && service.preacher_name.trim());
  const expectedWithPreacher = breakdownSum + (hasPreacher ? 1 : 0);
  if (breakdownSum > 0) {
    return Math.max(service.volunteers_served_count || 0, expectedWithPreacher);
  }
  return service.volunteers_served_count || (hasPreacher ? 1 : 0);
}

function sanitizeNumericInput(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly === '') return '';
  return digitsOnly.replace(/^0+(?=\d)/, '');
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const QUICK_DRAFT_KEY = 'hangout_service_quick_draft_v1';
const MODAL_DRAFT_KEY = 'hangout_service_modal_draft_v1';

interface ServicesViewProps {
  isVolunteerPortal?: boolean;
}

export const ServicesView: React.FC<ServicesViewProps> = ({ isVolunteerPortal = false }) => {
  const {
    services,
    visitors,
    addService,
    updateService,
    deleteService,
    saveMembersAttendance,
    saveSingleMinistry,
    savePreacher,
    volunteers,
    schedules
  } = useHangout();
  const { profile } = useAuth();
  
  const isVolunteer = profile?.role === 'volunteer';
  const isTeamLeader = profile?.role === 'lider_time';
  const isBaseLeader =
    profile?.role === 'lider_base' ||
    profile?.role === 'conselho' ||
    profile?.role === 'lider_ministerio';
  const todayDateStr = useMemo(() => getLocalTodayIso(), []);

  // ID do voluntário logado
  const currentVolunteerId = useMemo(() => {
    if (!profile) return null;
    const match = volunteers.find(
      (v) => (v.profile_id && v.profile_id === profile.id) || 
             (v.full_name && v.full_name.toLowerCase() === profile.full_name.toLowerCase())
    );
    return match ? match.id : profile.id;
  }, [profile, volunteers]);

  // Filtros de visualização
  const [searchTerm, setSearchTerm] = useState('');
  const [viewGranularity, setViewGranularity] = useState<'month' | 'semester' | 'year'>('month');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>(
    isTeamLeader && profile?.team ? profile.team : 'all'
  );

  // Estados dos modais
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);

  // Estado para Compartilhamento Exclusivo de Culto
  const [sharingService, setSharingService] = useState<Service | null>(null);
  const [sharedLink, setSharedLink] = useState<any | null>(null);
  const [loadingLink, setLoadingLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [togglingLink, setTogglingLink] = useState(false);

  // Destaques de Cultos / Conferências (sincronizados com DashboardView)
  const [highlights, setHighlights] = useState<DashboardHighlight[]>([]);
  const [highlightingService, setHighlightingService] = useState<Service | null>(null);
  const [highlightTitleInput, setHighlightTitleInput] = useState('');
  const [highlightDescInput, setHighlightDescInput] = useState('');
  const [savingHighlight, setSavingHighlight] = useState(false);

  const loadHighlights = React.useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard/highlights', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.highlights)) {
        setHighlights(data.highlights);
      }
    } catch {
      // ignore optional highlight load failure
    }
  }, []);

  useEffect(() => {
    loadHighlights();
  }, [loadHighlights]);

  const handleOpenHighlightServiceModal = (service: Service) => {
    setHighlightingService(service);
    setHighlightTitleInput('');
    setHighlightDescInput('');
  };

  const handleSaveServiceHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!highlightingService || !highlightTitleInput.trim()) return;
    const monthKey = highlightingService.service_date.slice(0, 7);
    try {
      setSavingHighlight(true);
      const res = await authFetch('/api/dashboard/highlights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey,
          title: highlightTitleInput.trim(),
          description: highlightDescInput.trim(),
          serviceIds: [highlightingService.id],
        }),
      });
      if (res.ok) {
        setHighlightingService(null);
        await loadHighlights();
      }
    } finally {
      setSavingHighlight(false);
    }
  };

  const handleToggleExistingHighlightForService = async (h: DashboardHighlight, serviceId: string) => {
    const exists = h.serviceIds.includes(serviceId);
    const nextIds = exists ? h.serviceIds.filter((id) => id !== serviceId) : [...h.serviceIds, serviceId];
    const res = await authFetch('/api/dashboard/highlights', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: h.id, serviceIds: nextIds }),
    });
    if (res.ok) {
      await loadHighlights();
    }
  };

  // Helper: contar contatos captados na Captação de Contatos para uma data específica
  const getCapturedSummaryForDate = React.useCallback(
    (dateStr: string) => {
      let visitorsCount = 0;
      let decisionsCount = 0;
      let baptismsCount = 0;
      let reconciliationsCount = 0;
      let peopleCount = 0;

      visitors.forEach((v) => {
        if (v.is_archived || v.visit_date !== dateStr) return;
        peopleCount += 1;
        const types = v.contact_types && v.contact_types.length > 0 ? v.contact_types : [v.contact_type || 'visitante'];
        for (const t of types) {
          if (t === 'aceitou_jesus') decisionsCount += 1;
          else if (t === 'batismo') baptismsCount += 1;
          else if (t === 'reconciliacao') reconciliationsCount += 1;
          else visitorsCount += 1;
        }
      });

      return {
        visitorsCount,
        decisionsCount,
        baptismsCount,
        reconciliationsCount,
        totalContacts: peopleCount,
      };
    },
    [visitors]
  );

  // Lançamento Rápido / Unitário (Separado: Pessoas no Culto vs Ministérios Unitários) com rascunho automático no localStorage
  const [quickDate, setQuickDate] = useState<string>(() => getLocalTodayIso());
  const [quickTeam, setQuickTeam] = useState<string>(
    (isTeamLeader || isVolunteer) && profile?.team ? profile.team : 'Time 1'
  );
  const [quickMembersInput, setQuickMembersInput] = useState<string>('');
  const [quickMembersDirty, setQuickMembersDirty] = useState<boolean>(false);
  const [quickSelectedMinistry, setQuickSelectedMinistry] = useState<string>(
    SERVICE_FORM_MINISTRIES[0]?.name || 'Hangout'
  );
  const [quickMinistryInput, setQuickMinistryInput] = useState<string>('');
  const [quickMinistryDirty, setQuickMinistryDirty] = useState<boolean>(false);
  const [quickDraftHydrated, setQuickDraftHydrated] = useState<boolean>(false);
  const [savingQuickMembers, setSavingQuickMembers] = useState<boolean>(false);
  const [savingQuickMinistry, setSavingQuickMinistry] = useState<boolean>(false);
  const [quickFeedback, setQuickFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Edição unitária inline dentro do card expandido do culto
  const [cardMinistryDrafts, setCardMinistryDrafts] = useState<Record<string, Record<string, string>>>({});
  const [savingCardUnitKey, setSavingCardUnitKey] = useState<string | null>(null);
  const [savedCardUnitKey, setSavedCardUnitKey] = useState<string | null>(null);

  // Form State do Modal Completo (campos numéricos como string para permitir apagar e deixar vazio livremente)
  const [serviceDate, setServiceDate] = useState(() => getLocalTodayIso());
  const [preacherName, setPreacherName] = useState('');
  const [servingTeam, setServingTeam] = useState<string>(
    isTeamLeader && profile?.team ? profile.team : 'Time 1'
  );
  const [membersAttendance, setMembersAttendance] = useState('');
  const [totalVisitors, setTotalVisitors] = useState('');
  const [decisionsJesus, setDecisionsJesus] = useState('');
  const [reconciliations, setReconciliations] = useState('');
  const [baptismDecisions, setBaptismDecisions] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalDraftNotice, setModalDraftNotice] = useState<boolean>(false);
  const [hasPendingModalDraft, setHasPendingModalDraft] = useState<boolean>(false);
  const [savingModalUnitKey, setSavingModalUnitKey] = useState<string | null>(null);

  // Quantidade de voluntários servindo por ministério: Record<ministryName, string>
  const [ministryVolunteerCounts, setMinistryVolunteerCounts] = useState<Record<string, string>>({});

  // Auto-ajuste do time para líder de time e voluntário e ministério padrão do líder de ministério
  useEffect(() => {
    if ((isTeamLeader || isVolunteer) && profile?.team) {
      setServingTeam(profile.team);
      setQuickTeam(profile.team);
      setSelectedTeamFilter(profile.team);
    }
    if (profile?.role === 'lider_ministerio' && profile?.ministry) {
      const firstMin = profile.ministry.split(',')[0]?.trim();
      if (firstMin && SERVICE_FORM_MINISTRIES.some((m) => m.name === firstMin)) {
        setQuickSelectedMinistry((prev) => (quickDraftHydrated ? prev : firstMin));
      }
    }
  }, [isTeamLeader, isVolunteer, profile?.team, profile?.role, profile?.ministry, quickDraftHydrated]);

  // Restaurar rascunho rápido e detectar rascunho pendente do modal ao abrir o site
  useEffect(() => {
    try {
      const rawQuick = localStorage.getItem(QUICK_DRAFT_KEY);
      if (rawQuick) {
        const parsed = JSON.parse(rawQuick);
        // A data sempre começa no dia de hoje (só muda se a pessoa escolher outra)
        if (!isTeamLeader && !isVolunteer && parsed.quickTeam) setQuickTeam(parsed.quickTeam);
        if (parsed.quickSelectedMinistry && SERVICE_FORM_MINISTRIES.some((m) => m.name === parsed.quickSelectedMinistry)) {
          setQuickSelectedMinistry(parsed.quickSelectedMinistry);
        }
        if (parsed.quickMembersDirty && typeof parsed.quickMembersInput === 'string') {
          setQuickMembersInput(parsed.quickMembersInput);
          setQuickMembersDirty(true);
        }
        if (parsed.quickMinistryDirty && typeof parsed.quickMinistryInput === 'string') {
          setQuickMinistryInput(parsed.quickMinistryInput);
          setQuickMinistryDirty(true);
        }
      }

      const rawModal = localStorage.getItem(MODAL_DRAFT_KEY);
      if (rawModal) {
        const parsedModal = JSON.parse(rawModal);
        const hasAnyContent = Boolean(
          parsedModal.membersAttendance ||
          parsedModal.totalVisitors ||
          parsedModal.decisionsJesus ||
          parsedModal.reconciliations ||
          parsedModal.baptismDecisions ||
          parsedModal.preacherName ||
          parsedModal.notes ||
          Object.values(parsedModal.ministryVolunteerCounts || {}).some((v) => String(v || '').trim() !== '')
        );
        setHasPendingModalDraft(hasAnyContent);
      }
    } catch {
      // ignore invalid draft JSON
    } finally {
      setQuickDraftHydrated(true);
    }
  }, [isVolunteerPortal, isTeamLeader, isVolunteer]);

  // Persistir rascunho rápido em tempo real para não perder ao sair do site
  useEffect(() => {
    if (!quickDraftHydrated) return;
    try {
      localStorage.setItem(
        QUICK_DRAFT_KEY,
        JSON.stringify({
          quickDate: isVolunteerPortal ? todayDateStr : quickDate,
          quickTeam,
          quickSelectedMinistry,
          quickMembersInput,
          quickMembersDirty,
          quickMinistryInput,
          quickMinistryDirty,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    quickDraftHydrated,
    isVolunteerPortal,
    todayDateStr,
    quickDate,
    quickTeam,
    quickSelectedMinistry,
    quickMembersInput,
    quickMembersDirty,
    quickMinistryInput,
    quickMinistryDirty,
  ]);

  // Culto correspondente à data/time do lançamento rápido
  const activeQuickDate = isVolunteerPortal ? todayDateStr : quickDate;
  const quickMatchedService = useMemo(() => {
    const onDate = services.filter((s) => s.service_date === activeQuickDate);
    if (onDate.length === 0) return null;
    return onDate.find((s) => s.serving_team === quickTeam) || onDate[0];
  }, [services, activeQuickDate, quickTeam]);

  // Quem está ministrando no culto da data do lançamento rápido
  const [quickPreacherInput, setQuickPreacherInput] = useState<string>('');
  const [quickPreacherDirty, setQuickPreacherDirty] = useState<boolean>(false);
  const [savingQuickPreacher, setSavingQuickPreacher] = useState<boolean>(false);

  useEffect(() => {
    if (!quickPreacherDirty) {
      setQuickPreacherInput(quickMatchedService?.preacher_name || '');
    }
  }, [quickMatchedService, quickPreacherDirty]);

  const handleSaveQuickPreacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingQuickPreacher(true);
      setQuickFeedback(null);
      await savePreacher({
        serviceId: quickMatchedService?.id,
        serviceDate: activeQuickDate,
        servingTeam: quickTeam,
        preacherName: quickPreacherInput,
      });
      setQuickPreacherDirty(false);
      setQuickFeedback({
        type: 'success',
        text: quickPreacherInput.trim()
          ? `Ministração de ${quickPreacherInput.trim()} salva com sucesso!`
          : 'Nome de quem ministra removido.',
      });
      setTimeout(() => setQuickFeedback(null), 3500);
    } catch (err: any) {
      setQuickFeedback({
        type: 'error',
        text: err?.message ? `Erro ao salvar quem está ministrando: ${err.message}` : 'Erro ao salvar quem está ministrando.',
      });
    } finally {
      setSavingQuickPreacher(false);
    }
  };

  // Preenche campos rápidos com o valor já salvo no banco quando não há rascunho pendente digitado
  useEffect(() => {
    if (!quickDraftHydrated) return;
    if (!quickMembersDirty) {
      const savedMembers = quickMatchedService?.members_attendance ?? 0;
      setQuickMembersInput(savedMembers > 0 ? String(savedMembers) : '');
    }
  }, [quickDraftHydrated, quickMatchedService, quickMembersDirty]);

  useEffect(() => {
    if (!quickDraftHydrated) return;
    if (!quickMinistryDirty) {
      const savedMinCount = quickMatchedService?.ministry_breakdown?.[quickSelectedMinistry]?.count ?? 0;
      setQuickMinistryInput(savedMinCount > 0 ? String(savedMinCount) : '');
    }
  }, [quickDraftHydrated, quickMatchedService, quickSelectedMinistry, quickMinistryDirty]);

  // Persistir rascunho completo do modal enquanto digita (anti-perda ao sair do site)
  useEffect(() => {
    if (!isModalOpen) return;
    try {
      localStorage.setItem(
        MODAL_DRAFT_KEY,
        JSON.stringify({
          editingServiceId,
          serviceDate: isVolunteerPortal ? todayDateStr : serviceDate,
          servingTeam,
          preacherName,
          membersAttendance,
          totalVisitors,
          decisionsJesus,
          reconciliations,
          baptismDecisions,
          notes,
          ministryVolunteerCounts,
        })
      );
      setHasPendingModalDraft(true);
    } catch {
      // ignore storage quota errors
    }
  }, [
    isModalOpen,
    editingServiceId,
    isVolunteerPortal,
    todayDateStr,
    serviceDate,
    servingTeam,
    preacherName,
    membersAttendance,
    totalVisitors,
    decisionsJesus,
    reconciliations,
    baptismDecisions,
    notes,
    ministryVolunteerCounts,
  ]);

  const showQuickSuccess = (text: string) => {
    setQuickFeedback({ type: 'success', text });
    setTimeout(() => setQuickFeedback(null), 3500);
  };

  // Salvar apenas "Pessoas no Culto (Membros)"
  const handleSaveQuickMembers = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingQuickMembers(true);
      setQuickFeedback(null);
      const count = Number(quickMembersInput) || 0;
      await saveMembersAttendance({
        serviceId: quickMatchedService?.id,
        serviceDate: activeQuickDate,
        servingTeam: quickTeam,
        membersCount: count,
      });
      setQuickMembersDirty(false);
      showQuickSuccess(`Quantidade de pessoas no culto (${count}) salva com sucesso!`);
    } catch (err: any) {
      setQuickFeedback({
        type: 'error',
        text: err?.message ? `Erro ao salvar pessoas no culto: ${err.message}` : 'Erro ao salvar quantidade.',
      });
    } finally {
      setSavingQuickMembers(false);
    }
  };

  // Salvar apenas 1 Ministério (Unitário)
  const handleSaveQuickMinistry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingQuickMinistry(true);
      setQuickFeedback(null);
      const count = Number(quickMinistryInput) || 0;
      await saveSingleMinistry({
        serviceId: quickMatchedService?.id,
        serviceDate: activeQuickDate,
        servingTeam: quickTeam,
        ministryName: quickSelectedMinistry,
        count,
      });
      setQuickMinistryDirty(false);
      showQuickSuccess(`${quickSelectedMinistry} salvo com ${count} voluntário${count === 1 ? '' : 's'}!`);
    } catch (err: any) {
      setQuickFeedback({
        type: 'error',
        text: err?.message ? `Erro ao salvar ${quickSelectedMinistry}: ${err.message}` : 'Erro ao salvar ministério.',
      });
    } finally {
      setSavingQuickMinistry(false);
    }
  };

  // Salvar 1 ministério diretamente do card expandido do culto
  const handleSaveCardMinistryUnit = async (service: Service, ministryName: string, rawVal: string) => {
    const unitKey = `${service.id}:${ministryName}`;
    try {
      setSavingCardUnitKey(unitKey);
      const count = Number(rawVal) || 0;
      await saveSingleMinistry({
        serviceId: service.id,
        serviceDate: service.service_date,
        servingTeam: service.serving_team || 'Time 1',
        ministryName,
        count,
      });
      setCardMinistryDrafts((prev) => {
        const next = { ...prev };
        if (next[service.id]) {
          const copy = { ...next[service.id] };
          delete copy[ministryName];
          next[service.id] = copy;
        }
        return next;
      });
      setSavedCardUnitKey(unitKey);
      setTimeout(() => setSavedCardUnitKey((curr) => (curr === unitKey ? null : curr)), 2000);
    } catch (err: any) {
      alert(err?.message ? `Erro ao salvar ${ministryName}: ${err.message}` : `Erro ao salvar ${ministryName}.`);
    } finally {
      setSavingCardUnitKey(null);
    }
  };

  // Salvar 1 ministério ou apenas Membros direto de dentro do Modal
  const handleSaveModalMembersOnly = async () => {
    const finalDate = isVolunteerPortal ? todayDateStr : serviceDate;
    try {
      setSavingModalUnitKey('__members__');
      await saveMembersAttendance({
        serviceId: editingServiceId || undefined,
        serviceDate: finalDate,
        servingTeam,
        membersCount: Number(membersAttendance) || 0,
      });
      showQuickSuccess(`Pessoas no culto (${Number(membersAttendance) || 0}) salvo no banco!`);
    } catch (err: any) {
      alert(err?.message || 'Erro ao salvar quantidade de pessoas.');
    } finally {
      setSavingModalUnitKey(null);
    }
  };

  const handleSaveModalSingleMinistry = async (ministryName: string) => {
    const finalDate = isVolunteerPortal ? todayDateStr : serviceDate;
    try {
      setSavingModalUnitKey(ministryName);
      const count = Number(ministryVolunteerCounts[ministryName]) || 0;
      await saveSingleMinistry({
        serviceId: editingServiceId || undefined,
        serviceDate: finalDate,
        servingTeam,
        ministryName,
        count,
      });
      showQuickSuccess(`${ministryName} (${count}) salvo no banco!`);
    } catch (err: any) {
      alert(err?.message || `Erro ao salvar ${ministryName}.`);
    } finally {
      setSavingModalUnitKey(null);
    }
  };

  // Cálculo automático de voluntários (ministérios + quem prega quando informado)
  const { totalVolunteersCalculated, ministriesInvolvedCount, ministryBreakdownCalculated } = useMemo(() => {
    let totalCount = 0;
    let ministriesWithVolunteers = 0;
    const breakdown: Record<string, { count: number; names: string }> = {};

    SERVICE_FORM_MINISTRIES.forEach((m) => {
      const count = Number(ministryVolunteerCounts[m.name]) || 0;
      totalCount += count;
      if (count > 0) {
        ministriesWithVolunteers += 1;
      }
      breakdown[m.name] = {
        count,
        names: ''
      };
    });

    if (preacherName.trim()) {
      totalCount += 1;
    }

    return {
      totalVolunteersCalculated: totalCount,
      ministriesInvolvedCount: ministriesWithVolunteers,
      ministryBreakdownCalculated: breakdown
    };
  }, [ministryVolunteerCounts, preacherName]);

  const applyCapturedContactsToForm = (dateStr: string) => {
    const captured = getCapturedSummaryForDate(dateStr);
    setTotalVisitors(captured.visitorsCount > 0 ? String(captured.visitorsCount) : '');
    setDecisionsJesus(captured.decisionsCount > 0 ? String(captured.decisionsCount) : '');
    setBaptismDecisions(captured.baptismsCount > 0 ? String(captured.baptismsCount) : '');
    setReconciliations(captured.reconciliationsCount > 0 ? String(captured.reconciliationsCount) : '');
  };

  const handleDiscardModalDraft = () => {
    try {
      localStorage.removeItem(MODAL_DRAFT_KEY);
    } catch {
      // ignore
    }
    setHasPendingModalDraft(false);
    setModalDraftNotice(false);
    setEditingServiceId(null);
    setServiceDate(getLocalTodayIso());
    setPreacherName('');
    setServingTeam((isTeamLeader || isVolunteer) && profile?.team ? profile.team : 'Time 1');
    setMembersAttendance('');
    applyCapturedContactsToForm(todayDateStr);
    setNotes('');
    const emptyCounts: Record<string, string> = {};
    SERVICE_FORM_MINISTRIES.forEach((m) => {
      emptyCounts[m.name] = '';
    });
    setMinistryVolunteerCounts(emptyCounts);
  };

  // Abrir modal para novo culto (restaurando rascunho se existir ou puxando contatos captados da data)
  const handleOpenNewModal = () => {
    try {
      const rawModal = localStorage.getItem(MODAL_DRAFT_KEY);
      if (rawModal) {
        const draft = JSON.parse(rawModal);
        if (!draft.editingServiceId) {
          setEditingServiceId(null);
          setServiceDate(getLocalTodayIso());
          setServingTeam((isTeamLeader || isVolunteer) && profile?.team ? profile.team : draft.servingTeam || 'Time 1');
          setPreacherName(draft.preacherName || '');
          setMembersAttendance(draft.membersAttendance || '');
          setTotalVisitors(draft.totalVisitors || '');
          setDecisionsJesus(draft.decisionsJesus || '');
          setReconciliations(draft.reconciliations || '');
          setBaptismDecisions(draft.baptismDecisions || '');
          setNotes(draft.notes || '');
          const restoredCounts: Record<string, string> = {};
          SERVICE_FORM_MINISTRIES.forEach((m) => {
            restoredCounts[m.name] = draft.ministryVolunteerCounts?.[m.name] || '';
          });
          setMinistryVolunteerCounts(restoredCounts);
          setModalDraftNotice(true);
          setIsModalOpen(true);
          return;
        }
      }
    } catch {
      // fallback to clean state
    }

    setModalDraftNotice(false);
    setEditingServiceId(null);
    setServiceDate(getLocalTodayIso());
    setPreacherName('');
    setServingTeam((isTeamLeader || isVolunteer) && profile?.team ? profile.team : 'Time 1');
    setMembersAttendance('');
    applyCapturedContactsToForm(todayDateStr);
    setNotes('');

    const initialCounts: Record<string, string> = {};
    SERVICE_FORM_MINISTRIES.forEach((m) => {
      initialCounts[m.name] = '';
    });
    setMinistryVolunteerCounts(initialCounts);
    setIsModalOpen(true);
  };

  // Abrir modal para edição de culto existente
  const handleOpenEditModal = (service: Service) => {
    setModalDraftNotice(false);
    setEditingServiceId(service.id);
    setServiceDate(isVolunteerPortal ? todayDateStr : service.service_date);
    setPreacherName(service.preacher_name || '');
    setServingTeam(service.serving_team || 'Time 1');
    setMembersAttendance(service.members_attendance ? String(service.members_attendance) : '');
    setTotalVisitors(service.total_visitors ? String(service.total_visitors) : '');
    setDecisionsJesus(service.decisions_jesus ? String(service.decisions_jesus) : '');
    setReconciliations(service.reconciliations ? String(service.reconciliations) : '');
    setBaptismDecisions(service.baptism_decisions ? String(service.baptism_decisions) : '');
    setNotes(service.notes || '');

    // Reconstituir contagem de voluntários por ministério a partir de ministry_breakdown
    const counts: Record<string, string> = {};
    const breakdown = service.ministry_breakdown || {};

    SERVICE_FORM_MINISTRIES.forEach((m) => {
      const savedCount = breakdown[m.name]?.count ?? 0;
      counts[m.name] = savedCount > 0 ? String(savedCount) : '';
    });

    setMinistryVolunteerCounts(counts);
    setIsModalOpen(true);
  };

  // Submissão do formulário (Criar ou Atualizar)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);

      const finalServiceDate = isVolunteerPortal ? todayDateStr : serviceDate;

      const payload = {
        service_date: finalServiceDate,
        service_name: `Culto • ${servingTeam}`,
        service_time: '19:30',
        preacher_name: preacherName.trim() || undefined,
        serving_team: servingTeam,
        members_attendance: Number(membersAttendance) || 0,
        total_visitors: Number(totalVisitors) || 0,
        decisions_jesus: Number(decisionsJesus) || 0,
        reconciliations: Number(reconciliations) || 0,
        baptism_decisions: Number(baptismDecisions) || 0,
        volunteers_served_count: totalVolunteersCalculated,
        volunteers_served_ids: [],
        ministry_breakdown: ministryBreakdownCalculated,
        notes,
        status: 'approved' as const,
      };

      if (editingServiceId) {
        await updateService(editingServiceId, payload);
      } else {
        await addService(payload);
      }

      try {
        localStorage.removeItem(MODAL_DRAFT_KEY);
      } catch {
        // ignore
      }
      setHasPendingModalDraft(false);
      setModalDraftNotice(false);
      setIsModalOpen(false);
      setEditingServiceId(null);
    } catch (err: any) {
      console.error(err);
      alert(err?.message ? `Erro ao salvar dados do culto: ${err.message}` : 'Erro ao salvar dados do culto. Verifique a conexão.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirmar Exclusão
  const handleConfirmDelete = async () => {
    if (!serviceToDelete) return;
    try {
      setIsDeleting(true);
      await deleteService(serviceToDelete.id);
      setServiceToDelete(null);
    } catch (err) {
      console.error(err);
      alert('Erro ao excluir culto.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Compartilhamento
  const handleOpenShareModal = async (service: Service) => {
    setSharingService(service);
    setSharedLink(null);
    setLoadingLink(true);
    setLinkCopied(false);

    try {
      const res = await fetch('/api/shared/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'service',
          resourceId: service.id,
          title: `${service.service_name || 'Culto Hangout'} (${new Date(service.service_date).toLocaleDateString('pt-BR')})`,
          createdBy: profile?.id
        })
      });
      const data = await res.json();
      if (data.link) {
        setSharedLink(data.link);
      }
    } catch (err) {
      console.error('Erro ao gerar link de culto:', err);
    } finally {
      setLoadingLink(false);
    }
  };

  const handleToggleLinkActive = async () => {
    if (!sharedLink) return;
    try {
      setTogglingLink(true);
      const res = await fetch('/api/shared/link', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: sharedLink.token,
          isActive: !sharedLink.is_active
        })
      });
      const data = await res.json();
      if (data.link) {
        setSharedLink(data.link);
      }
    } catch (err) {
      console.error('Erro ao alterar status do link:', err);
    } finally {
      setTogglingLink(false);
    }
  };

  const handleCopyGeneratedLink = () => {
    if (typeof window === 'undefined' || !sharingService) return;
    const url = `${window.location.origin}/culto/${sharingService.id}${sharedLink?.token ? `?token=${sharedLink.token}` : ''}`;
    navigator.clipboard.writeText(url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  // Opções do filtro de período baseado na granularidade
  const periodOptions = useMemo(() => {
    if (viewGranularity === 'month') {
      return [
        { key: 'all', label: 'Todos os Meses' },
        ...PERIOD_MONTHS
      ];
    } else if (viewGranularity === 'semester') {
      return [
        { key: 'all', label: 'Todos os Semestres' },
        { key: '2026-sem1', label: '1º Semestre 2026 (Jan - Jun)' },
        { key: '2026-sem2', label: '2º Semestre 2026 (Jul - Dez)' },
        { key: '2027-sem1', label: '1º Semestre 2027 (Jan - Jun)' },
        { key: '2027-sem2', label: '2º Semestre 2027 (Jul - Dez)' },
      ];
    } else {
      return [
        { key: 'all', label: 'Todos os Anos' },
        { key: '2027', label: 'Ano de 2027' },
        { key: '2026', label: 'Ano de 2026' },
      ];
    }
  }, [viewGranularity]);

  // Filtragem dos cultos
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      // 0. No link do voluntário (/voluntario), exibe estritamente os registros da data de hoje
      if (isVolunteerPortal && s.service_date !== todayDateStr) {
        return false;
      }

      // 1. Busca por nome do culto ou pregador
      const q = searchTerm.toLowerCase();
      const matchesSearch = 
        !q || 
        (s.service_name && s.service_name.toLowerCase().includes(q)) ||
        (s.preacher_name && s.preacher_name.toLowerCase().includes(q));

      // 2. Filtro por Time: Líder de Time e Voluntário têm acesso aos cultos do seu time
      let matchesTeam = true;
      if ((isTeamLeader || isVolunteer) && profile?.team) {
        matchesTeam = s.serving_team === profile.team;
      } else if (selectedTeamFilter !== 'all') {
        matchesTeam = s.serving_team === selectedTeamFilter;
      }

      // 3. Filtro por Período
      let matchesPeriod = true;
      if (!isVolunteerPortal && selectedPeriod !== 'all') {
        const sDate = s.service_date; // YYYY-MM-DD
        const yearMonth = sDate.substring(0, 7); // YYYY-MM
        const year = sDate.substring(0, 4);

        if (viewGranularity === 'month') {
          matchesPeriod = yearMonth === selectedPeriod;
        } else if (viewGranularity === 'semester') {
          if (selectedPeriod === '2026-sem1') {
            matchesPeriod = year === '2026' && parseInt(sDate.substring(5, 7)) <= 6;
          } else if (selectedPeriod === '2026-sem2') {
            matchesPeriod = year === '2026' && parseInt(sDate.substring(5, 7)) >= 7;
          } else if (selectedPeriod === '2027-sem1') {
            matchesPeriod = year === '2027' && parseInt(sDate.substring(5, 7)) <= 6;
          } else if (selectedPeriod === '2027-sem2') {
            matchesPeriod = year === '2027' && parseInt(sDate.substring(5, 7)) >= 7;
          }
        } else if (viewGranularity === 'year') {
          matchesPeriod = year === selectedPeriod;
        }
      }

      return matchesSearch && matchesTeam && matchesPeriod;
    });
  }, [
    services, 
    searchTerm, 
    isTeamLeader, 
    isVolunteer,
    isVolunteerPortal,
    todayDateStr,
    profile?.team, 
    selectedTeamFilter, 
    selectedPeriod, 
    viewGranularity
  ]);

  // Métricas agregadas do período filtrado
  const filteredMetrics = useMemo(() => {
    const count = filteredServices.length;
    const members = filteredServices.reduce((acc, s) => acc + (s.members_attendance || 0), 0);
    const visitors = filteredServices.reduce((acc, s) => acc + (s.total_visitors || 0), 0);
    const decisions = filteredServices.reduce((acc, s) => acc + (s.decisions_jesus || 0), 0);
    const volunteersServed = filteredServices.reduce((acc, s) => acc + getServiceTotalVolunteers(s), 0);
    const reconciliationsTot = filteredServices.reduce((acc, s) => acc + (s.reconciliations || 0), 0);
    const baptismsTot = filteredServices.reduce((acc, s) => acc + (s.baptism_decisions || 0), 0);

    return {
      count,
      members,
      visitors,
      decisions,
      volunteersServed,
      reconciliationsTot,
      baptismsTot
    };
  }, [filteredServices]);

  // Gráfico de Evolução: período próprio (mês, semestre ou ano)
  const MONTH_ABBR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const MONTH_FULL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const [chartMode, setChartMode] = useState<'month' | 'semester' | 'year'>('month');
  const [chartYear, setChartYear] = useState<string>(() => getLocalTodayIso().slice(0, 4));
  const [chartMonth, setChartMonth] = useState<number>(() => Number(getLocalTodayIso().slice(5, 7)));
  const [chartSemester, setChartSemester] = useState<1 | 2>(() => (Number(getLocalTodayIso().slice(5, 7)) <= 6 ? 1 : 2));

  const chartYearOptions = useMemo(() => {
    const set = new Set<string>([getLocalTodayIso().slice(0, 4)]);
    for (const s of services) if (s.service_date) set.add(s.service_date.slice(0, 4));
    return Array.from(set).sort();
  }, [services]);

  const chartServices = useMemo(
    () => services.filter((s) => s.service_date && (selectedTeamFilter === 'all' || s.serving_team === selectedTeamFilter)),
    [services, selectedTeamFilter]
  );

  const chartData = useMemo(() => {
    const toPoint = (list: Service[]) => ({
      // Pessoas presentes = contagem do culto (já inclui os visitantes)
      present: list.reduce((acc, s) => acc + servicePresence(s.service_date, s.members_attendance || 0, s.total_visitors || 0), 0),
      members: list.reduce((acc, s) => acc + (s.members_attendance || 0), 0),
      visitors: list.reduce((acc, s) => acc + (s.total_visitors || 0), 0),
      decisions: list.reduce((acc, s) => acc + (s.decisions_jesus || 0), 0),
      baptisms: list.reduce((acc, s) => acc + (s.baptism_decisions || 0), 0),
      reconciliations: list.reduce((acc, s) => acc + (s.reconciliations || 0), 0),
      volunteers: list.reduce((acc, s) => acc + getServiceTotalVolunteers(s), 0),
    });

    if (chartMode === 'month') {
      const key = `${chartYear}-${String(chartMonth).padStart(2, '0')}`;
      return chartServices
        .filter((s) => s.service_date.startsWith(key))
        .sort((a, b) => a.service_date.localeCompare(b.service_date))
        .map((s) => ({
          id: s.id,
          dateLabel: new Date(s.service_date + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
          cultos: 1,
          ...toPoint([s]),
        }));
    }

    // Semestre / ano: um ponto por mês com o total dos cultos daquele mês
    const months = chartMode === 'year' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : chartSemester === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
    return months
      .map((m) => {
        const key = `${chartYear}-${String(m).padStart(2, '0')}`;
        const list = chartServices.filter((s) => s.service_date.startsWith(key));
        return { id: key, dateLabel: MONTH_ABBR[m - 1], cultos: list.length, ...toPoint(list) };
      })
      .filter((p) => p.cultos > 0);
  }, [chartServices, chartMode, chartYear, chartMonth, chartSemester]);

  const chartPeriodLabel =
    chartMode === 'month'
      ? `${MONTH_FULL[chartMonth - 1]} de ${chartYear}`
      : chartMode === 'semester'
        ? `${chartSemester}º semestre de ${chartYear}`
        : `Ano ${chartYear}`;

  const maxChartVal = useMemo(() => {
    if (chartData.length === 0) return 50;
    const max = Math.max(
      ...chartData.map((d) =>
        Math.max(d.members, d.visitors, d.decisions, d.baptisms, d.reconciliations, d.volunteers)
      )
    );
    return Math.max(max + 5, 20);
  }, [chartData]);

  // Tendência das pessoas presentes: último culto vs culto anterior
  const presentTrend = useMemo(() => {
    if (chartData.length < 2) return null;
    const last = chartData[chartData.length - 1].present;
    const unit = chartMode === 'month' ? 'culto' : 'mês';
    const prev = chartData[chartData.length - 2].present;
    const diff = last - prev;
    const pct = prev > 0 ? Math.round((diff / prev) * 100) : null;
    return { diff, pct, up: diff >= 0, unit };
  }, [chartData, chartMode]);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">Dados de Cultos</h2>
            {isTeamLeader && (
              <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                Líder: {profile?.team}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Registro oficial de cultos: membros, visitantes, decisões e voluntários escalados
          </p>
        </div>
      </div>

      {/* Painel Separado e Unitário: Pessoas no Culto vs Ministério Unitário (com auto-save em rascunho) */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-sm space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Lançamento Rápido Separado & Unitário</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Os números digitados ficam salvos automaticamente no aparelho caso você saia do site, e cada parte salva direto no banco sem apagar as outras.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isVolunteerPortal && (
              <input
                type="date"
                value={quickDate}
                onChange={(e) => {
                  setQuickDate(e.target.value);
                  setQuickPreacherDirty(false);
                  setQuickMembersDirty(false);
                  setQuickMinistryDirty(false);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            )}

            {!(isTeamLeader || isVolunteer) && (
              <select
                value={quickTeam}
                onChange={(e) => {
                  setQuickTeam(e.target.value);
                  setQuickMembersDirty(false);
                  setQuickMinistryDirty(false);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {TEAMS_LIST.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {quickFeedback && (
          <div
            className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold border ${
              quickFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
            }`}
          >
            {quickFeedback.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
            <span>{quickFeedback.text}</span>
          </div>
        )}

        {/* Quem está ministrando no dia */}
        <form
          onSubmit={handleSaveQuickPreacher}
          className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 flex flex-col gap-2 sm:flex-row sm:items-end dark:border-amber-500/30 dark:bg-amber-950/20"
        >
          <div className="flex-1">
            <label className="text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5" />
              <span>Quem está ministrando</span>
              <span className="normal-case font-semibold text-amber-700/80 dark:text-amber-300/80">
                ({new Date(activeQuickDate + 'T00:00:00').toLocaleDateString('pt-BR')})
              </span>
            </label>
            <input
              type="text"
              value={quickPreacherInput}
              onChange={(e) => {
                setQuickPreacherInput(e.target.value);
                setQuickPreacherDirty(true);
              }}
              placeholder="Nome de quem está ministrando..."
              className="mt-1 h-10 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-amber-500 focus:outline-none dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={savingQuickPreacher}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-50 transition-all active:scale-95"
          >
            {savingQuickPreacher ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Salvar</span>
          </button>
        </form>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Bloco Separado 1: Quantidade de Pessoas no Culto */}
          <form
            onSubmit={handleSaveQuickMembers}
            className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 flex flex-col justify-between gap-3 dark:border-emerald-500/30 dark:bg-emerald-950/20"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>1. Quantas Pessoas Têm no Culto</span>
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Salva apenas o público de membros separado do restante dos dados.
                </p>
              </div>
              {quickMembersDirty ? (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  Rascunho local
                </span>
              ) : quickMatchedService ? (
                <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                  Salvo: {quickMatchedService.members_attendance || 0}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(0, (Number(quickMembersInput) || 0) - 1);
                    setQuickMembersInput(next > 0 ? String(next) : '');
                    setQuickMembersDirty(true);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-slate-900 dark:text-emerald-300"
                  title="Diminuir 1"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="0"
                  value={quickMembersInput}
                  onChange={(e) => {
                    setQuickMembersInput(sanitizeNumericInput(e.target.value));
                    setQuickMembersDirty(true);
                  }}
                  className="h-10 w-full rounded-xl border border-emerald-300 bg-white px-3 text-center text-base font-black text-emerald-900 focus:border-emerald-500 focus:outline-none dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = (Number(quickMembersInput) || 0) + 1;
                    setQuickMembersInput(String(next));
                    setQuickMembersDirty(true);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-slate-900 dark:text-emerald-300"
                  title="Somar +1"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="submit"
                disabled={savingQuickMembers}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition-all active:scale-95"
              >
                {savingQuickMembers ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Salvar Pessoas</span>
              </button>
            </div>
          </form>

          {/* Bloco Unitário 2: Lançar apenas 1 Ministério (ex: Hangout ou Staff) */}
          <form
            onSubmit={handleSaveQuickMinistry}
            className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4 flex flex-col justify-between gap-3 dark:border-blue-500/30 dark:bg-blue-950/20"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" />
                  <span>2. Lançamento Unitário por Ministério</span>
                </span>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Cada ministério lança apenas a sua quantidade (ex: só HANGOUT ou só STAFF).
                </p>
              </div>
              {quickMinistryDirty ? (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  Rascunho local
                </span>
              ) : quickMatchedService ? (
                <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                  Salvo em {quickSelectedMinistry}: {quickMatchedService.ministry_breakdown?.[quickSelectedMinistry]?.count ?? 0}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={quickSelectedMinistry}
                onChange={(e) => {
                  setQuickSelectedMinistry(e.target.value);
                  setQuickMinistryDirty(false);
                }}
                className="h-10 rounded-xl border border-blue-200 bg-white px-3 text-xs font-black text-slate-800 focus:border-blue-500 focus:outline-none dark:border-blue-500/40 dark:bg-slate-900 dark:text-white"
              >
                {SERVICE_FORM_MINISTRIES.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 flex-1 min-w-[140px]">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(0, (Number(quickMinistryInput) || 0) - 1);
                    setQuickMinistryInput(next > 0 ? String(next) : '');
                    setQuickMinistryDirty(true);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300"
                  title="Diminuir 1"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="0"
                  value={quickMinistryInput}
                  onChange={(e) => {
                    setQuickMinistryInput(sanitizeNumericInput(e.target.value));
                    setQuickMinistryDirty(true);
                  }}
                  className="h-10 w-full rounded-xl border border-blue-300 bg-white px-3 text-center text-base font-black text-blue-800 focus:border-blue-500 focus:outline-none dark:border-blue-500/40 dark:bg-slate-900 dark:text-blue-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = (Number(quickMinistryInput) || 0) + 1;
                    setQuickMinistryInput(String(next));
                    setQuickMinistryDirty(true);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-white text-blue-700 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300"
                  title="Somar +1"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="submit"
                disabled={savingQuickMinistry}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95"
              >
                {savingQuickMinistry ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Salvar {quickSelectedMinistry}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Barra de Filtros (oculta no link do voluntário para exibir apenas o dia atual) */}
      {isVolunteerPortal ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 flex items-center gap-3 text-xs text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="flex-1">
            <span className="font-bold">
              Preenchimento do Dia ({new Date(todayDateStr + 'T00:00:00').toLocaleDateString('pt-BR')}):{' '}
            </span>
            <span>
              Você visualiza e preenche apenas os dados do culto de hoje do {profile?.team || 'seu time'}. Registros anteriores ficam ocultos.
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Alternador Granularidade: Mês | Semestre | Ano */}
            <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1 border border-slate-200/60 dark:bg-slate-800 dark:border-slate-700">
              <button
                onClick={() => { setViewGranularity('month'); setSelectedPeriod('all'); }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  viewGranularity === 'month' ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-700 dark:text-blue-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Mês
              </button>
              <button
                onClick={() => { setViewGranularity('semester'); setSelectedPeriod('all'); }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  viewGranularity === 'semester' ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-700 dark:text-blue-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Semestre
              </button>
              <button
                onClick={() => { setViewGranularity('year'); setSelectedPeriod('all'); }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  viewGranularity === 'year' ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-700 dark:text-blue-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Ano
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Seletor de Período */}
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400" />
                <select
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {periodOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filtro por Time */}
              {(isTeamLeader || isVolunteer) && profile?.team ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300">
                  <Layers className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{profile.team}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-slate-400" />
                  <select
                    value={selectedTeamFilter}
                    onChange={(e) => setSelectedTeamFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="all">Todos os Times</option>
                    <option value="Time 1">Time 1</option>
                    <option value="Time 2">Time 2</option>
                    <option value="Time 3">Time 3</option>
                    <option value="Time 4">Time 4</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Campo de Busca Rápida */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nome do culto ou pregador responsável..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:bg-slate-800"
            />
          </div>
        </div>
      )}

      {/* Indicadores Agregados do Período */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Visitantes</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-blue-600 dark:text-blue-400">{filteredMetrics.visitors}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">total</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Membros Presentes</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{filteredMetrics.members}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">presentes</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Decisões por Cristo</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600 dark:text-rose-400">{filteredMetrics.decisions}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">decisões</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Batismos</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-cyan-600 dark:text-cyan-400">{filteredMetrics.baptismsTot}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">batismos</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">Reconciliações</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-purple-600 dark:text-purple-400">{filteredMetrics.reconciliationsTot}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">reconciliações</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Voluntários Servindo</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{filteredMetrics.volunteersServed}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">em escalas</span>
          </div>
        </div>
      </div>

      {/* Gráfico de Evolução dos Cultos: só pastores, conselho e líderes de ministério (nunca no link do voluntário) */}
      {!isVolunteerPortal && isBaseLeader && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <span>Evolução por Culto</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {chartMode === 'month'
                  ? `Culto a culto — ${chartPeriodLabel}`
                  : `Total de cada mês — ${chartPeriodLabel}`}
              </p>
            </div>

              <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                {(
                  [
                    { key: 'month', label: 'Mês' },
                    { key: 'semester', label: 'Semestre' },
                    { key: 'year', label: 'Ano' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setChartMode(opt.key)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                      chartMode === opt.key
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {chartMode === 'month' && (
                <select
                  value={chartMonth}
                  onChange={(e) => setChartMonth(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {MONTH_FULL.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              )}

              {chartMode === 'semester' && (
                <select
                  value={chartSemester}
                  onChange={(e) => setChartSemester(Number(e.target.value) === 2 ? 2 : 1)}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value={1}>1º semestre (Jan–Jun)</option>
                  <option value={2}>2º semestre (Jul–Dez)</option>
                </select>
              )}

              <select
                value={chartYear}
                onChange={(e) => setChartYear(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {chartYearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {presentTrend && (
              <span
                className={`inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-xs font-black ${
                  presentTrend.up
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                }`}
                title="Pessoas presentes no último culto comparado ao culto anterior"
              >
                {presentTrend.up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                <span>
                  {presentTrend.diff >= 0 ? '+' : ''}
                  {presentTrend.diff} pessoas
                  {presentTrend.pct !== null ? ` (${presentTrend.pct >= 0 ? '+' : ''}${presentTrend.pct}%)` : ''} no último {presentTrend.unit}
                </span>
              </span>
            )}
          </div>

          {chartData.length === 0 ? (
            <div className="mt-4 flex h-40 items-center justify-center rounded-2xl border border-dashed border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Nenhum culto lançado em {chartPeriodLabel}.
            </div>
          ) : (
          <div className="mt-4 h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 24, right: 16, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="evoPresent" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="evoVolunteers" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                  labelFormatter={(label, payload) => {
                    if (chartMode === 'month') return `Culto de ${label}`;
                    const n = (payload?.[0]?.payload as { cultos?: number } | undefined)?.cultos || 0;
                    return `${label} de ${chartYear} — ${n} ${n === 1 ? 'culto' : 'cultos'}`;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} iconType="circle" />
                <Area
                  type="monotone"
                  dataKey="present"
                  name="Pessoas presentes"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  fill="url(#evoPresent)"
                  dot={{ r: 3.5, fill: '#2563EB', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                >
                  {chartData.length <= 16 && (
                    <LabelList dataKey="present" position="top" style={{ fontSize: 10, fontWeight: 800, fill: '#1D4ED8' }} />
                  )}
                </Area>
                <Area
                  type="monotone"
                  dataKey="volunteers"
                  name="Pessoas servindo"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  fill="url(#evoVolunteers)"
                  dot={{ r: 3.5, fill: '#F59E0B', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                >
                  {chartData.length <= 16 && (
                    <LabelList dataKey="volunteers" position="top" style={{ fontSize: 10, fontWeight: 800, fill: '#B45309' }} />
                  )}
                </Area>
                <Line type="monotone" dataKey="visitors" name="Visitantes" stroke="#0EA5E9" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="decisions" name="Aceitaram Jesus" stroke="#F43F5E" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="reconciliations" name="Reconciliações" stroke="#A855F7" strokeWidth={2} dot={{ r: 2.5 }} />
                <Line type="monotone" dataKey="baptisms" name="Batismos" stroke="#06B6D4" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          )}
        </div>
      )}

      {/* Lista de Cards de Cultos */}
      <div className="space-y-4">
        {filteredServices.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400 bg-white dark:border-slate-700 dark:bg-slate-900">
            <Calendar className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              {isVolunteerPortal ? 'Nenhum culto preenchido hoje ainda' : 'Nenhum culto encontrado no período'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isVolunteerPortal
                ? `Use o painel acima para lançar os dados de hoje (${new Date(todayDateStr + 'T00:00:00').toLocaleDateString('pt-BR')}).`
                : isTeamLeader
                ? `Não há cultos lançados para o ${profile?.team} no filtro selecionado.`
                : 'Use o painel de lançamento acima para registrar as presenças e os voluntários por ministério.'}
            </p>
          </div>
        ) : (
          filteredServices.map((service) => {
            const isExpanded = expandedServiceId === service.id;
            const breakdown = service.ministry_breakdown || {};
            const totalVol = getServiceTotalVolunteers(service);
            const serviceHighlights = highlights.filter((h) => h.serviceIds.includes(service.id));
            const isHighlighted = serviceHighlights.length > 0;

            return (
              <div 
                key={service.id} 
                className={`overflow-hidden rounded-3xl border shadow-sm transition-all hover:shadow-md ${
                  isHighlighted
                    ? 'border-sky-300 bg-sky-50/40 ring-1 ring-sky-200 dark:border-sky-500/40 dark:bg-sky-950/20 dark:ring-sky-500/20'
                    : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                {/* Linha Principal do Culto */}
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl font-black text-white text-xs shadow-sm ${
                        isHighlighted ? 'bg-sky-500' : 'bg-blue-600'
                      }`}
                    >
                      {new Date(service.service_date + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 dark:text-white text-base">Culto • {service.serving_team || 'Hangout'}</h3>
                        {serviceHighlights.map((h) => (
                          <span
                            key={h.id}
                            className="inline-flex items-center gap-1 rounded-full bg-sky-500 px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm"
                          >
                            <HangoutCloudIcon className="h-3 w-3 text-white" />
                            <span>{h.title}</span>
                          </span>
                        ))}
                        {service.serving_team && (
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30">
                            ⚡ {service.serving_team}
                          </span>
                        )}
                        {service.preacher_name && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                            <Mic className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                            <span>Ministrando: {service.preacher_name}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Data: {new Date(service.service_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                  </div>

                  {/* Números Principais em Badges */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-xl bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300" title="Membros Presentes">
                      👥 {service.members_attendance || 0} pessoas no culto
                    </span>
                    <span className="rounded-xl bg-blue-50 px-3 py-1.5 font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300" title="Visitantes">
                      👋 {service.total_visitors} visitantes
                    </span>
                    <span className="rounded-xl bg-rose-50 px-3 py-1.5 font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" title="Decisões por Jesus">
                      ❤️ {service.decisions_jesus} decisões
                    </span>
                    <span className="rounded-xl bg-cyan-50 px-3 py-1.5 font-bold text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300" title="Batismos">
                      💧 {service.baptism_decisions || 0} batismos
                    </span>
                    <span className="rounded-xl bg-purple-50 px-3 py-1.5 font-bold text-purple-700 dark:bg-purple-500/20 dark:text-purple-300" title="Reconciliações">
                      🕊️ {service.reconciliations || 0} reconciliações
                    </span>
                    <span className="rounded-xl bg-amber-50 px-3 py-1.5 font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300" title="Voluntários Servindo">
                      🛡️ {totalVol} voluntários
                    </span>

                    {/* Botão de Expandir Detalhes */}
                    <button
                      onClick={() => setExpandedServiceId(isExpanded ? null : service.id)}
                      className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 active:scale-95 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <span>Voluntários por Ministério</span>
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>

                    {/* Botão Gerar Link do Culto (oculto no link do voluntário) */}
                    {!isVolunteerPortal && (
                      <button
                        onClick={() => handleOpenShareModal(service)}
                        className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 font-bold text-blue-700 hover:bg-blue-100 active:scale-95 transition-all dark:border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300 dark:hover:bg-blue-500/30"
                        title="Gerar link individual para compartilhar os dados deste culto"
                      >
                        <Share2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Link</span>
                      </button>
                    )}

                    {/* Botão Editar Culto (Líderes e Voluntários) */}
                    <button
                      onClick={() => handleOpenEditModal(service)}
                      className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-white active:scale-95 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      title="Editar dados deste culto"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
                      <span className="hidden sm:inline">Editar</span>
                    </button>

                    {/* Botão Destacar Culto / Conferência (Full Access Leaders) */}
                    {isBaseLeader && (
                      <button
                        onClick={() => handleOpenHighlightServiceModal(service)}
                        className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-bold active:scale-95 transition-colors ${
                          isHighlighted
                            ? 'border-sky-300 bg-sky-500 text-white hover:bg-sky-600 dark:border-sky-500/40'
                            : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300 dark:hover:bg-sky-500/30'
                        }`}
                        title="Destacar este culto com evento, série ou conferência no Dashboard"
                      >
                        <HangoutCloudIcon className={`h-3.5 w-3.5 ${isHighlighted ? 'text-white' : 'text-sky-600 dark:text-sky-400'}`} />
                        <span className="hidden sm:inline">{isHighlighted ? 'Destaque' : 'Destacar'}</span>
                      </button>
                    )}

                    {/* Botão Excluir Culto (Apenas Líder Base) */}
                    {isBaseLeader && (
                      <button
                        onClick={() => setServiceToDelete(service)}
                        className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-700 hover:bg-rose-100 active:scale-95 transition-colors dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300 dark:hover:bg-rose-500/30"
                        title="Excluir este culto"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                        <span className="hidden sm:inline">Excluir</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Bloco Expandido: VOLUNTÁRIOS SERVINDO POR MINISTÉRIO */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200/60 dark:border-slate-800">
                      <div>
                        <h4 className="font-black text-slate-900 dark:text-white text-xs sm:text-sm uppercase tracking-wider flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                          <span>VOLUNTÁRIOS SERVINDO POR MINISTÉRIO</span>
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {service.serving_team ? `Equipe em serviço: ${service.serving_team}` : 'Escala geral de voluntários'}
                          {service.preacher_name ? ` • Inclui pregador (${service.preacher_name})` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-blue-600 px-3.5 py-1 text-xs font-black text-white shadow-xs">
                        Total: {totalVol} voluntários
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                      {SERVICE_FORM_MINISTRIES.map((min) => {
                        const savedCount = breakdown[min.name]?.count || 0;
                        const count = Number(savedCount) || 0;
                        const hasServed = count > 0;
                        const draftVal = cardMinistryDrafts[service.id]?.[min.name];
                        const currentInput = draftVal !== undefined ? draftVal : (count > 0 ? String(count) : '');
                        const isModified = draftVal !== undefined && (Number(draftVal) || 0) !== count;
                        const unitKey = `${service.id}:${min.name}`;
                        const isUnitSaving = savingCardUnitKey === unitKey;
                        const isUnitSaved = savedCardUnitKey === unitKey;

                        return (
                          <div 
                            key={min.name}
                            className={`rounded-2xl border p-3 transition-all ${
                              hasServed || isModified
                                ? 'border-blue-200 bg-white shadow-xs dark:border-blue-500/40 dark:bg-slate-900' 
                                : 'border-slate-200/70 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 dark:text-white text-xs truncate mr-1" title={min.name}>
                                {min.name}
                              </span>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                isUnitSaved
                                  ? 'bg-emerald-600 text-white'
                                  : hasServed
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}>
                                {isUnitSaved ? 'Salvo ✓' : count}
                              </span>
                            </div>

                            <p className="mt-1 text-[10px] text-slate-400 truncate">{min.description}</p>

                            <div className="mt-2.5 flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                placeholder="0"
                                value={currentInput}
                                onChange={(e) => {
                                  const clean = sanitizeNumericInput(e.target.value);
                                  setCardMinistryDrafts((prev) => ({
                                    ...prev,
                                    [service.id]: {
                                      ...(prev[service.id] || {}),
                                      [min.name]: clean,
                                    },
                                  }));
                                }}
                                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1 text-center text-xs font-black text-blue-700 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300"
                              />
                              <button
                                type="button"
                                disabled={isUnitSaving}
                                onClick={() => handleSaveCardMinistryUnit(service, min.name, currentInput)}
                                className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                                  isModified
                                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                                    : 'bg-slate-100 text-slate-700 hover:bg-blue-600 hover:text-white dark:bg-slate-800 dark:text-slate-300'
                                }`}
                                title={`Salvar apenas ${min.name}`}
                              >
                                {isUnitSaving ? '...' : 'Salvar'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {service.notes && (
                      <div className="mt-3 rounded-xl bg-white p-3 border border-slate-200 text-xs text-slate-700 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300">
                        <span className="font-bold text-slate-900 dark:text-white">Observações Operacionais:</span> {service.notes}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL DE LANÇAR / EDITAR CULTO (COM SELEÇÃO DE VOLUNTÁRIOS) */}
      {/* ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm">
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            {/* Header Fixo */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:px-8 shrink-0 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">
                  {editingServiceId ? 'Editar Dados do Culto' : 'Lançar Dados do Culto'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Preencha os indicadores apurados e informe a quantidade de voluntários por ministério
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

            {/* Formulário com rolagem independente */}
            <form id="service-modal-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-5">
              {modalDraftNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
                  <span>💾 Rascunho restaurado automaticamente! Seus números não foram perdidos ao sair do site.</span>
                  <button
                    type="button"
                    onClick={handleDiscardModalDraft}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"
                  >
                    Descartar Rascunho
                  </button>
                </div>
              )}

              {/* 1. Time e Data */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12 rounded-2xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
                <div className="sm:col-span-8">
                  <label className="text-xs font-bold uppercase text-blue-900 dark:text-blue-300 flex items-center gap-1.5 mb-2">
                    <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Time Responsável por este Culto *</span>
                  </label>
                  {(isTeamLeader || isVolunteer) && profile?.team ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-amber-900 flex items-center justify-between dark:bg-amber-500/20 dark:border-amber-500/30 dark:text-amber-200">
                      <span>⚡ Culto vinculado ao seu time: <strong>{profile?.team}</strong></span>
                      <span className="text-[10px] bg-amber-200 text-amber-900 px-2.5 py-0.5 rounded-full font-black dark:bg-amber-500/30 dark:text-amber-200">
                        {isTeamLeader ? 'Líder de Time' : 'Voluntário'}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {TEAMS_LIST.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setServingTeam(t)}
                          className={`rounded-xl py-2 px-3 text-xs font-bold transition-all ${
                            servingTeam === t 
                              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-2 ring-blue-600 ring-offset-1 dark:ring-offset-slate-900' 
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="sm:col-span-4">
                  <label className="text-xs font-bold uppercase text-blue-900 dark:text-blue-300 block mb-2">Data do Culto *</label>
                  <input
                    type="date"
                    required
                    disabled={isVolunteerPortal}
                    value={isVolunteerPortal ? todayDateStr : serviceDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setServiceDate(nextDate);
                      if (!editingServiceId && nextDate) {
                        applyCapturedContactsToForm(nextDate);
                      }
                    }}
                    className={`w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
                      isVolunteerPortal ? 'opacity-70 cursor-not-allowed bg-slate-100 dark:bg-slate-800/70' : ''
                    }`}
                  />
                </div>
              </div>

              {/* 2. SEPARADO: QUANTIDADE DE PESSOAS NO CULTO */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <Users className="h-4 w-4" />
                      <span>Bloco 1 — Quantas Pessoas Têm no Culto (Separado)</span>
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Salve o público de membros independentemente do restante dos dados.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingModalUnitKey === '__members__'}
                    onClick={handleSaveModalMembersOnly}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingModalUnitKey === '__members__' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>Salvar só Pessoas</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">👥 Membros Presentes no Culto</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={membersAttendance}
                      onChange={(e) => setMembersAttendance(sanitizeNumericInput(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-emerald-300 bg-white p-2.5 text-sm font-black text-emerald-800 placeholder-slate-400 focus:border-emerald-500 focus:outline-none dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300 dark:placeholder-slate-600"
                    />
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-white/80 p-3 text-xs dark:border-emerald-500/20 dark:bg-slate-900/60">
                    <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">Público Total Estimado (Membros + Visitantes)</span>
                    <span className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                      {(Number(membersAttendance) || 0) + (Number(totalVisitors) || 0)} pessoas
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. RESTANTE DOS DADOS: Pregador, Visitantes e Decisões (sincronizado com Captação de Contatos) */}
              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200/80 space-y-4 dark:bg-slate-800/60 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                      Bloco 2 — Restante dos Dados (Contatos & Pregador)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Visitantes, Decisões, Batismos e Reconciliações captados na data já contabilizam automaticamente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyCapturedContactsToForm(isVolunteerPortal ? todayDateStr : serviceDate)}
                    className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Sincronizar da Captação ({getCapturedSummaryForDate(isVolunteerPortal ? todayDateStr : serviceDate).totalContacts})</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <Mic className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                      <span>Quem está ministrando</span>
                    </label>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      preacherName.trim()
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}>
                      {preacherName.trim() ? '✓ +1 voluntário' : 'Conta +1 voluntário'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={preacherName}
                    onChange={(e) => setPreacherName(e.target.value)}
                    placeholder="Nome de quem está ministrando..."
                    className="mt-1 w-full rounded-xl border border-amber-200 bg-white p-2.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none dark:border-amber-500/30 dark:bg-slate-900 dark:text-slate-100 dark:placeholder-slate-500"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div>
                    <label className="text-xs font-bold uppercase text-blue-700 dark:text-blue-400">👋 Visitantes</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={totalVisitors}
                      onChange={(e) => setTotalVisitors(sanitizeNumericInput(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-blue-200 bg-white p-2.5 text-sm font-black text-blue-700 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-300 dark:placeholder-slate-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-rose-700 dark:text-rose-400">❤️ Decisões Jesus</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={decisionsJesus}
                      onChange={(e) => setDecisionsJesus(sanitizeNumericInput(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-rose-200 bg-white p-2.5 text-sm font-black text-rose-700 placeholder-slate-400 focus:border-rose-500 focus:outline-none dark:border-rose-500/30 dark:bg-slate-900 dark:text-rose-300 dark:placeholder-slate-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-cyan-700 dark:text-cyan-400">💧 Batismos</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={baptismDecisions}
                      onChange={(e) => setBaptismDecisions(sanitizeNumericInput(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-cyan-200 bg-white p-2.5 text-sm font-black text-cyan-700 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-cyan-500/30 dark:bg-slate-900 dark:text-cyan-300 dark:placeholder-slate-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-purple-700 dark:text-purple-400">🕊️ Reconciliações</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={reconciliations}
                      onChange={(e) => setReconciliations(sanitizeNumericInput(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-purple-200 bg-white p-2.5 text-sm font-black text-purple-700 placeholder-slate-400 focus:border-purple-500 focus:outline-none dark:border-purple-500/30 dark:bg-slate-900 dark:text-purple-300 dark:placeholder-slate-600"
                    />
                  </div>
                </div>
              </div>

              {/* 4. VOLUNTÁRIOS SERVINDO POR MINISTÉRIO (COM SALVAMENTO UNITÁRIO) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-700 dark:bg-slate-800/40">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
                  <div>
                    <h4 className="font-black text-slate-900 dark:text-white text-sm flex items-center gap-2 uppercase tracking-wider">
                      <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>Bloco 3 — Voluntários por Ministério (Unitário)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Cada ministério pode salvar apenas o seu número imediatamente, sem interferir nos outros ministérios.
                    </p>
                  </div>

                  {/* Badge de Total Calculado */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="rounded-full bg-blue-600 px-3.5 py-1 text-xs font-black text-white shadow-xs">
                      Total: {totalVolunteersCalculated} Voluntários{preacherName.trim() ? ' (incl. pregador)' : ''}
                    </span>
                    <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-black text-purple-800 border border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30">
                      {ministriesInvolvedCount} Ministérios
                    </span>
                  </div>
                </div>

                {/* Grade com os Ministérios do Culto e salvamento unitário individual */}
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SERVICE_FORM_MINISTRIES.map((min) => {
                    const rawValue = ministryVolunteerCounts[min.name] ?? '';
                    const numericCount = Number(rawValue) || 0;
                    const isActive = numericCount > 0;
                    const isSavingThisMin = savingModalUnitKey === min.name;

                    return (
                      <div
                        key={min.name}
                        className={`rounded-2xl border p-3 flex flex-col justify-between transition-all ${
                          isActive
                            ? 'border-blue-300 bg-blue-50/40 dark:border-blue-500/40 dark:bg-blue-500/10'
                            : 'border-slate-200/80 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-900/60'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate mr-1" title={min.name}>
                              {min.name}
                            </span>
                            {isActive && (
                              <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0"></span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate mt-0.5">
                            {min.description}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            placeholder="0"
                            value={rawValue}
                            onChange={(e) => {
                              const val = sanitizeNumericInput(e.target.value);
                              setMinistryVolunteerCounts((prev) => ({
                                ...prev,
                                [min.name]: val
                              }));
                            }}
                            className="w-full rounded-xl border border-slate-200 bg-white p-2 text-center text-sm font-black text-blue-700 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300 dark:placeholder-slate-600"
                          />
                          <button
                            type="button"
                            disabled={isSavingThisMin}
                            onClick={() => handleSaveModalSingleMinistry(min.name)}
                            className="shrink-0 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-2 text-[11px] font-bold text-blue-700 hover:bg-blue-600 hover:text-white disabled:opacity-50 transition-colors dark:border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300"
                            title={`Salvar apenas ${min.name} direto no banco`}
                          >
                            {isSavingThisMin ? '...' : 'Salvar'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. Observações */}
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">Observações Operacionais</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Informações adicionais do culto, ocorrências ou destaques..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500"
                />
              </div>
            </form>

            {/* Rodapé Fixo */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-4 sm:px-8 bg-slate-50 shrink-0 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-white transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="service-modal-form"
                disabled={isSubmitting}
                className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95"
              >
                {isSubmitting ? 'Salvando...' : editingServiceId ? 'Salvar Alterações' : 'Salvar Dados do Culto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE CULTO */}
      {/* ========================================================= */}
      {serviceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100 dark:bg-slate-900 dark:border-slate-800">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 mb-4 dark:bg-rose-500/20 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">Excluir Dados do Culto</h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Tem certeza que deseja excluir o registro do culto de{' '}
              <strong>{new Date(serviceToDelete.service_date + 'T00:00:00').toLocaleDateString('pt-BR')}</strong> ({serviceToDelete.service_name})?
              Esta ação removerá as presenças e estatísticas associadas.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setServiceToDelete(null)}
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
      {/* MODAL DE COMPARTILHAMENTO DE LINK EXCLUSIVO DE CULTO */}
      {/* ========================================================= */}
      {sharingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden dark:bg-slate-900 dark:border-slate-800">
            {/* Cabeçalho */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white text-base">Link Exclusivo do Culto</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {sharingService.service_name} • {new Date(sharingService.service_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSharingService(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Conteúdo */}
            <div className="p-6 space-y-5">
              {loadingLink ? (
                <div className="flex flex-col items-center justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                  <p className="mt-2 text-xs font-bold text-slate-500 dark:text-slate-400">Gerando link seguro...</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status do Link</span>
                    {sharedLink?.is_active ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        Ativo e Disponível
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 border border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30">
                        <span className="h-2 w-2 rounded-full bg-rose-500"></span>
                        Desativado / Revogado
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      URL para Compartilhar
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          readOnly
                          value={
                            typeof window !== 'undefined'
                              ? `${window.location.origin}/culto/${sharingService.id}${sharedLink?.token ? `?token=${sharedLink.token}` : ''}`
                              : ''
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3 pr-10 text-xs font-mono font-medium text-slate-700 select-all focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        />
                        <Link2 className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                      </div>
                      <button
                        onClick={handleCopyGeneratedLink}
                        disabled={!sharedLink?.is_active}
                        className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 shadow-xs ${
                          linkCopied
                            ? 'bg-emerald-600 text-white'
                            : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95 disabled:opacity-50'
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
                        const url = `${window.location.origin}/culto/${sharingService.id}${sharedLink?.token ? `?token=${sharedLink.token}` : ''}`;
                        window.open(url, '_blank');
                      }}
                      disabled={!sharedLink?.is_active}
                      className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ExternalLink className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                      <span>Abrir Página</span>
                    </button>

                    <button
                      onClick={() => {
                        const url = `${window.location.origin}/culto/${sharingService.id}${sharedLink?.token ? `?token=${sharedLink.token}` : ''}`;
                        const text = encodeURIComponent(`Dados do Culto Hangout - ${sharingService.service_name} (${new Date(sharingService.service_date + 'T00:00:00').toLocaleDateString('pt-BR')}):\n${url}`);
                        window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
                      }}
                      disabled={!sharedLink?.is_active}
                      className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30"
                    >
                      <span>Compartilhar WhatsApp</span>
                    </button>
                  </div>

                  {sharedLink && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sharedLink.is_active ? 'Precisa cancelar este link?' : 'Deseja reativar o link anterior?'}
                      </div>
                      <button
                        onClick={handleToggleLinkActive}
                        disabled={togglingLink}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                          sharedLink.is_active
                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300'
                        }`}
                      >
                        {togglingLink && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>
                          {sharedLink.is_active ? 'Revogar / Desativar' : 'Reativar Link'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-4 flex justify-end dark:border-slate-800 dark:bg-slate-950/60">
              <button
                onClick={() => setSharingService(null)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DESTACAR CULTO / CONFERÊNCIA NO DASHBOARD */}
      {highlightingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-sky-700 border border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30">
                  <HangoutCloudIcon className="h-3.5 w-3.5" />
                  Destaque no Dashboard
                </span>
                <h3 className="mt-2 text-lg font-black text-slate-900 dark:text-white">
                  Culto de {new Date(highlightingService.service_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Vincule este culto a uma conferência, série ou evento especial para gerar as setas e destaques visuais no Dashboard.
                </p>
              </div>
              <button
                onClick={() => setHighlightingService(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {highlights.filter((h) => h.monthKey === highlightingService.service_date.slice(0, 7)).length > 0 && (
              <div className="mb-5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Destaques existentes neste mês
                </p>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {highlights
                    .filter((h) => h.monthKey === highlightingService.service_date.slice(0, 7))
                    .map((h) => {
                      const isLinked = h.serviceIds.includes(highlightingService.id);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          disabled={savingHighlight}
                          onClick={() => handleToggleExistingHighlightForService(h, highlightingService.id)}
                          className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                            isLinked
                              ? 'border-sky-400 bg-sky-50 text-sky-900 dark:border-sky-500/50 dark:bg-sky-950/40 dark:text-sky-100'
                              : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{h.title}</p>
                            {h.description && (
                              <p className="text-[11px] opacity-75 truncate">{h.description}</p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                              isLinked
                                ? 'bg-sky-500 text-white'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {isLinked ? 'Vinculado' : 'Vincular'}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveServiceHighlight} className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Ou criar novo destaque para este culto
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Evento / Conferência / Série
                </label>
                <input
                  type="text"
                  required
                  value={highlightTitleInput}
                  onChange={(e) => setHighlightTitleInput(e.target.value)}
                  placeholder="Ex: Conferência, Noite Especial, Série..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Observação opcional
                </label>
                <input
                  type="text"
                  value={highlightDescInput}
                  onChange={(e) => setHighlightDescInput(e.target.value)}
                  placeholder="Motivo do impacto nos números deste culto"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setHighlightingService(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={savingHighlight || !highlightTitleInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-600 disabled:opacity-50"
                >
                  <HangoutCloudIcon className="h-3.5 w-3.5 text-white" />
                  <span>{savingHighlight ? 'Salvando...' : 'Criar e Destacar Culto'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
