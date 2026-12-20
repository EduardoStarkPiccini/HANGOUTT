'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { authFetch } from '@/lib/supabase/authFetch';
import { useAuth } from '@/context/AuthContext';
import { extractVisitorRegionMeta } from '@/lib/visitorRegion';
import { generateDashboardPdf } from '@/lib/dashboardPdfExport';
import { HangoutCloudIcon } from '@/components/ui/HangoutCloudIcon';
import { Service, ServiceVisitor } from '@/types/hangout';
import type { DashboardHighlight } from '@/app/api/dashboard/highlights/route';
import {
  Users,
  Droplets,
  TrendingUp,
  Calendar,
  BarChart3,
  Plus,
  Edit3,
  Trash2,
  X,
  Loader2,
  Check,
  FileDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

const PERIOD_OPTIONS = [
  { key: '2026-01', label: 'Janeiro de 2026', shortName: 'janeiro', abbrev: 'Jan', year: '2026' },
  { key: '2026-02', label: 'Fevereiro de 2026', shortName: 'fevereiro', abbrev: 'Fev', year: '2026' },
  { key: '2026-03', label: 'Março de 2026', shortName: 'março', abbrev: 'Mar', year: '2026' },
  { key: '2026-04', label: 'Abril de 2026', shortName: 'abril', abbrev: 'Abr', year: '2026' },
  { key: '2026-05', label: 'Maio de 2026', shortName: 'maio', abbrev: 'Mai', year: '2026' },
  { key: '2026-06', label: 'Junho de 2026', shortName: 'junho', abbrev: 'Jun', year: '2026' },
  { key: '2026-07', label: 'Julho de 2026', shortName: 'julho', abbrev: 'Jul', year: '2026' },
  { key: '2026-08', label: 'Agosto de 2026', shortName: 'agosto', abbrev: 'Ago', year: '2026' },
  { key: '2026-09', label: 'Setembro de 2026', shortName: 'setembro', abbrev: 'Set', year: '2026' },
  { key: '2026-10', label: 'Outubro de 2026', shortName: 'outubro', abbrev: 'Out', year: '2026' },
  { key: '2026-11', label: 'Novembro de 2026', shortName: 'novembro', abbrev: 'Nov', year: '2026' },
  { key: '2026-12', label: 'Dezembro de 2026', shortName: 'dezembro', abbrev: 'Dez', year: '2026' },
  { key: '2027-01', label: 'Janeiro de 2027', shortName: 'janeiro', abbrev: 'Jan', year: '2027' },
  { key: '2027-02', label: 'Fevereiro de 2027', shortName: 'fevereiro', abbrev: 'Fev', year: '2027' },
  { key: '2027-03', label: 'Março de 2027', shortName: 'março', abbrev: 'Mar', year: '2027' },
  { key: '2027-04', label: 'Abril de 2027', shortName: 'abril', abbrev: 'Abr', year: '2027' },
  { key: '2027-05', label: 'Maio de 2027', shortName: 'maio', abbrev: 'Mai', year: '2027' },
  { key: '2027-06', label: 'Junho de 2027', shortName: 'junho', abbrev: 'Jun', year: '2027' },
  { key: '2027-07', label: 'Julho de 2027', shortName: 'julho', abbrev: 'Jul', year: '2027' },
  { key: '2027-08', label: 'Agosto de 2027', shortName: 'agosto', abbrev: 'Ago', year: '2027' },
  { key: '2027-09', label: 'Setembro de 2027', shortName: 'setembro', abbrev: 'Set', year: '2027' },
  { key: '2027-10', label: 'Outubro de 2027', shortName: 'outubro', abbrev: 'Out', year: '2027' },
  { key: '2027-11', label: 'Novembro de 2027', shortName: 'novembro', abbrev: 'Nov', year: '2027' },
  { key: '2027-12', label: 'Dezembro de 2027', shortName: 'dezembro', abbrev: 'Dez', year: '2027' },
];

const ANNUAL_OPTIONS = [
  { key: 'year-2026', year: '2026', label: 'Ano 2026 (Anual)' },
  { key: 'year-2027', year: '2027', label: 'Ano 2027 (Anual)' },
];

function getDefaultDashboardMonth(): string {
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return PERIOD_OPTIONS.some((p) => p.key === key) ? key : '2026-12';
}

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

interface AggregatedMetrics {
  celebracoes: number;
  visitantes: number;
  voluntarios: number;
  reconciliacoes: number;
  decisoes: number;
  batismos: number;
  participacoes: number;
}

/**
 * Consolida os indicadores combinando os registros de cultos com os contatos captados na mesma data,
 * garantindo que "Aceitaram Jesus" / "Encontro com Jesus", batismos, reconciliações e visitantes
 * reflitam fielmente tanto lançamentos do culto quanto da Captação de Contatos.
 */
function aggregateServicesWithContacts(
  serviceList: Service[],
  visitorList: ServiceVisitor[] = [],
  includeVisitorFallback = true
): AggregatedMetrics {
  const byDate: Record<
    string,
    {
      celebracoes: number;
      members: number;
      svcVisitantes: number;
      voluntarios: number;
      svcReconciliacoes: number;
      svcDecisoes: number;
      svcBatismos: number;
      capVisitantes: number;
      capReconciliacoes: number;
      capDecisoes: number;
      capBatismos: number;
    }
  > = {};

  const ensureDate = (dateKey: string) => {
    if (!byDate[dateKey]) {
      byDate[dateKey] = {
        celebracoes: 0,
        members: 0,
        svcVisitantes: 0,
        voluntarios: 0,
        svcReconciliacoes: 0,
        svcDecisoes: 0,
        svcBatismos: 0,
        capVisitantes: 0,
        capReconciliacoes: 0,
        capDecisoes: 0,
        capBatismos: 0,
      };
    }
    return byDate[dateKey];
  };

  for (const s of serviceList) {
    const key = s.service_date || `no-date-${s.id}`;
    const bucket = ensureDate(key);
    bucket.celebracoes += 1;
    bucket.members += Number(s.members_attendance) || 0;
    bucket.svcVisitantes += Number(s.total_visitors) || 0;
    bucket.voluntarios += getServiceTotalVolunteers(s);
    bucket.svcReconciliacoes += Number(s.reconciliations) || 0;
    bucket.svcDecisoes += Number(s.decisions_jesus) || 0;
    bucket.svcBatismos += Number(s.baptism_decisions) || 0;
  }

  if (includeVisitorFallback) {
    for (const v of visitorList) {
      if (v.is_archived || !v.visit_date) continue;
      const bucket = ensureDate(v.visit_date);
      const meta = extractVisitorRegionMeta({
        interests: v.interests,
        neighborhood: v.neighborhood,
        contacted_by_integration: v.contacted_by_integration,
      });
      if (meta.contact_type === 'aceitou_jesus') {
        bucket.capDecisoes += 1;
      } else if (meta.contact_type === 'batismo') {
        bucket.capBatismos += 1;
      } else if (meta.contact_type === 'reconciliacao') {
        bucket.capReconciliacoes += 1;
      } else {
        bucket.capVisitantes += 1;
      }
    }
  }

  return Object.values(byDate).reduce<AggregatedMetrics>(
    (acc, b) => {
      const visitantes = Math.max(b.svcVisitantes, b.capVisitantes);
      const decisoes = Math.max(b.svcDecisoes, b.capDecisoes);
      const batismos = Math.max(b.svcBatismos, b.capBatismos);
      const reconciliacoes = Math.max(b.svcReconciliacoes, b.capReconciliacoes);
      return {
        celebracoes: acc.celebracoes + b.celebracoes,
        visitantes: acc.visitantes + visitantes,
        voluntarios: acc.voluntarios + b.voluntarios,
        reconciliacoes: acc.reconciliacoes + reconciliacoes,
        decisoes: acc.decisoes + decisoes,
        batismos: acc.batismos + batismos,
        participacoes: acc.participacoes + b.members + visitantes,
      };
    },
    {
      celebracoes: 0,
      visitantes: 0,
      voluntarios: 0,
      reconciliacoes: 0,
      decisoes: 0,
      batismos: 0,
      participacoes: 0,
    }
  );
}

export const DashboardView: React.FC = () => {
  const { services, visitors, volunteers } = useHangout();
  const { profile } = useAuth();

  // Seletor de período dinâmico com base no mês atual
  const [selectedMonth, setSelectedMonth] = useState<string>(getDefaultDashboardMonth);

  // Escopo do painel Big Numbers
  const [bigNumbersScope, setBigNumbersScope] = useState<'all' | '2026' | '2027' | 'month'>('all');

  // Destaques / Eventos / Conferências especiais persistidos no banco
  const [highlights, setHighlights] = useState<DashboardHighlight[]>([]);
  const [loadingHighlights, setLoadingHighlights] = useState<boolean>(true);
  const [isHighlightModalOpen, setIsHighlightModalOpen] = useState<boolean>(false);
  const [editingHighlight, setEditingHighlight] = useState<DashboardHighlight | null>(null);
  const [formTitle, setFormTitle] = useState<string>('');
  const [formMonthKey, setFormMonthKey] = useState<string>(() => getDefaultDashboardMonth());
  const [formDescription, setFormDescription] = useState<string>('');
  const [formServiceIds, setFormServiceIds] = useState<string[]>([]);
  const [isSavingHighlight, setIsSavingHighlight] = useState<boolean>(false);
  const [highlightError, setHighlightError] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const canManageHighlights =
    profile?.role === 'lider_base' ||
    profile?.role === 'conselho' ||
    profile?.role === 'lider_ministerio';

  const fetchHighlights = useCallback(async () => {
    try {
      setLoadingHighlights(true);
      const res = await fetch('/api/dashboard/highlights', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.highlights)) {
        setHighlights(data.highlights);
      }
    } catch (err) {
      console.warn('Erro ao carregar destaques do dashboard:', err);
    } finally {
      setLoadingHighlights(false);
    }
  }, []);

  useEffect(() => {
    fetchHighlights();
  }, [fetchHighlights]);

  const isTeamLeader = profile?.role === 'lider_time';
  const userTeam = profile?.team;

  // Filtra serviços se for líder de time
  const scopedServices = useMemo(() => {
    if (isTeamLeader && userTeam) {
      return services.filter((s) => s.serving_team === userTeam);
    }
    return services;
  }, [isTeamLeader, userTeam, services]);

  const activeVisitors = useMemo(() => {
    return visitors.filter((v) => !v.is_archived);
  }, [visitors]);

  const selectedAnnualYear = useMemo(() => {
    return ANNUAL_OPTIONS.find((a) => a.key === selectedMonth)?.year || null;
  }, [selectedMonth]);

  const activePeriodPrefix = selectedAnnualYear ? `${selectedAnnualYear}-` : selectedMonth;

  // Serviços e contatos do período selecionado (mês ou ano completo)
  const monthServices = useMemo(() => {
    return scopedServices.filter((s) => s.service_date && s.service_date.startsWith(activePeriodPrefix));
  }, [scopedServices, activePeriodPrefix]);

  const monthVisitors = useMemo(() => {
    return activeVisitors.filter((v) => v.visit_date && v.visit_date.startsWith(activePeriodPrefix));
  }, [activeVisitors, activePeriodPrefix]);

  const monthAggregated = useMemo(() => {
    return aggregateServicesWithContacts(monthServices, monthVisitors, !isTeamLeader);
  }, [monthServices, monthVisitors, isTeamLeader]);

  // Período imediatamente anterior para cálculo de crescimento
  const prevMonthKey = useMemo(() => {
    if (selectedAnnualYear) {
      const prevYear = String(Number(selectedAnnualYear) - 1);
      return `${prevYear}-`;
    }
    const idx = PERIOD_OPTIONS.findIndex((p) => p.key === selectedMonth);
    return idx > 0 ? PERIOD_OPTIONS[idx - 1].key : null;
  }, [selectedMonth, selectedAnnualYear]);

  const prevMonthServices = useMemo(() => {
    if (!prevMonthKey) return [];
    return scopedServices.filter((s) => s.service_date && s.service_date.startsWith(prevMonthKey));
  }, [scopedServices, prevMonthKey]);

  // 1. Novas Pessoas (visitantes da ficha ou do culto no período)
  const totalNewPeople = monthAggregated.visitantes;

  // 2. Batismos
  const totalBaptisms = monthAggregated.batismos;

  // 3. Jovens que aceitaram Jesus (Encontro com Jesus)
  const totalDecisionsJesus = monthAggregated.decisoes;

  // 4. Crescimento (compara participantes do período atual com o período anterior)
  const monthlyGrowth = useMemo(() => {
    const currentTotal = monthAggregated.participacoes;
    const prevTotal = prevMonthServices.reduce(
      (acc, s) => acc + (s.members_attendance || 0) + (s.total_visitors || 0),
      0
    );

    if (prevTotal > 0) {
      const growth = (((currentTotal - prevTotal) / prevTotal) * 100).toFixed(1);
      return { value: `${Number(growth) >= 0 ? '+' : ''}${growth}%`, isPositive: Number(growth) >= 0 };
    }
    if (currentTotal > 0) {
      return { value: '+100%', isPositive: true };
    }
    return { value: '0.0%', isPositive: true };
  }, [monthAggregated.participacoes, prevMonthServices]);

  // Dados para o Gráfico (cultos individuais no mês OU meses no modo anual)
  const chartData = useMemo(() => {
    if (selectedAnnualYear) {
      const yearMonths = PERIOD_OPTIONS.filter((p) => p.year === selectedAnnualYear);
      return yearMonths.map((opt) => {
        const mSvcs = monthServices.filter((s) => s.service_date && s.service_date.startsWith(opt.key));
        const mVis = monthVisitors.filter((v) => v.visit_date && v.visit_date.startsWith(opt.key));
        const stats = aggregateServicesWithContacts(mSvcs, mVis, !isTeamLeader);
        const members = mSvcs.reduce((acc, s) => acc + (s.members_attendance || 0), 0);
        return {
          label: opt.abbrev,
          visitantes: stats.visitantes,
          membros: members,
          decisoes: stats.decisoes,
          batismos: stats.batismos,
          reconciliacoes: stats.reconciliacoes,
        };
      });
    }

    if (monthServices.length === 0) {
      return [{ label: 'Sem cultos no período', visitantes: 0, membros: 0, decisoes: 0, batismos: 0, reconciliacoes: 0 }];
    }

    return [...monthServices]
      .sort((a, b) => a.service_date.localeCompare(b.service_date))
      .map((s) => {
        const d = new Date(s.service_date + 'T00:00:00');
        const dayLabel = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        const dayStats = aggregateServicesWithContacts(
          [s],
          monthVisitors.filter((v) => v.visit_date === s.service_date),
          !isTeamLeader
        );
        return {
          label: dayLabel,
          visitantes: dayStats.visitantes,
          membros: s.members_attendance || 0,
          decisoes: dayStats.decisoes,
          batismos: dayStats.batismos,
          reconciliacoes: dayStats.reconciliacoes,
        };
      });
  }, [selectedAnnualYear, monthServices, monthVisitors, isTeamLeader]);

  const currentPeriodLabel =
    ANNUAL_OPTIONS.find((a) => a.key === selectedMonth)?.label ||
    PERIOD_OPTIONS.find((p) => p.key === selectedMonth)?.label ||
    selectedMonth;

  // Big Numbers agregados por escopo (100% dados reais do banco)
  const bigNumbersData = useMemo(() => {
    let targetServices = scopedServices;
    let targetVisitors = activeVisitors;
    let targetHighlights = highlights;
    let scopeLabel = 'Acumulado Geral';

    if (bigNumbersScope === '2026') {
      targetServices = scopedServices.filter((s) => s.service_date?.startsWith('2026-'));
      targetVisitors = activeVisitors.filter((v) => v.visit_date?.startsWith('2026-'));
      targetHighlights = highlights.filter((h) => h.monthKey.startsWith('2026-'));
      scopeLabel = 'Ano 2026';
    } else if (bigNumbersScope === '2027') {
      targetServices = scopedServices.filter((s) => s.service_date?.startsWith('2027-'));
      targetVisitors = activeVisitors.filter((v) => v.visit_date?.startsWith('2027-'));
      targetHighlights = highlights.filter((h) => h.monthKey.startsWith('2027-'));
      scopeLabel = 'Ano 2027';
    } else if (bigNumbersScope === 'month') {
      targetServices = monthServices;
      targetVisitors = monthVisitors;
      targetHighlights = selectedAnnualYear
        ? highlights.filter((h) => h.monthKey.startsWith(`${selectedAnnualYear}-`))
        : highlights.filter((h) => h.monthKey === selectedMonth);
      scopeLabel = currentPeriodLabel;
    }

    return {
      stats: aggregateServicesWithContacts(targetServices, targetVisitors, !isTeamLeader),
      eventsCount: targetHighlights.length,
      scopeLabel,
    };
  }, [
    scopedServices,
    activeVisitors,
    highlights,
    bigNumbersScope,
    monthServices,
    monthVisitors,
    selectedMonth,
    selectedAnnualYear,
    currentPeriodLabel,
    isTeamLeader,
  ]);

  const activePeriodYear = selectedAnnualYear || (selectedMonth.startsWith('2027') ? '2027' : '2026');

  // Grade Mensal (Months) exibe exclusivamente os 12 meses do ano selecionado no filtro principal
  const visibleMonths = useMemo(() => {
    return PERIOD_OPTIONS.filter((m) => m.year === activePeriodYear);
  }, [activePeriodYear]);

  const monthlyStatsMap = useMemo(() => {
    const map: Record<string, { stats: AggregatedMetrics; highlights: DashboardHighlight[] }> = {};
    for (const opt of PERIOD_OPTIONS) {
      const mServices = scopedServices.filter((s) => s.service_date && s.service_date.startsWith(opt.key));
      const mVisitors = activeVisitors.filter((v) => v.visit_date && v.visit_date.startsWith(opt.key));
      // Série multi-meses (ex: Revival Night com vários meses vinculados) não polui a setinha de um mês específico
      const mHighlights = highlights.filter((h) => {
        if (h.monthKey !== opt.key) return false;
        if (h.serviceIds.length > 1) {
          const linkedMonths = new Set(
            scopedServices
              .filter((s) => h.serviceIds.includes(s.id) && s.service_date)
              .map((s) => s.service_date.slice(0, 7))
          );
          if (linkedMonths.size > 1) return false;
        }
        return true;
      });
      map[opt.key] = {
        stats: aggregateServicesWithContacts(mServices, mVisitors, !isTeamLeader),
        highlights: mHighlights,
      };
    }
    return map;
  }, [scopedServices, activeVisitors, highlights, isTeamLeader]);

  const monthsFilterLabel = `Ano ${activePeriodYear} (Jan–Dez)`;

  // Dados pré-computados dos destaques para UI e exportação PDF
  const highlightCardsData = useMemo(() => {
    return highlights.map((h) => {
      const usesAllMonthServices = h.serviceIds.length === 0;
      const linkedServices = usesAllMonthServices
        ? scopedServices.filter((s) => s.service_date && s.service_date.startsWith(h.monthKey))
        : scopedServices.filter((s) => h.serviceIds.includes(s.id));

      const linkedDates = new Set(linkedServices.map((s) => s.service_date).filter(Boolean));
      const linkedVisitors = usesAllMonthServices
        ? activeVisitors.filter((v) => v.visit_date && v.visit_date.startsWith(h.monthKey))
        : activeVisitors.filter((v) => v.visit_date && linkedDates.has(v.visit_date));

      const distinctMonths = Array.from(
        new Set(linkedServices.map((s) => s.service_date?.slice(0, 7)).filter(Boolean))
      ).sort();

      let monthLabel = PERIOD_OPTIONS.find((p) => p.key === h.monthKey)?.label || h.monthKey;
      if (distinctMonths.length > 1) {
        const firstOpt = PERIOD_OPTIONS.find((p) => p.key === distinctMonths[0]);
        const lastOpt = PERIOD_OPTIONS.find((p) => p.key === distinctMonths[distinctMonths.length - 1]);
        if (firstOpt && lastOpt) {
          monthLabel =
            firstOpt.year === lastOpt.year
              ? `${firstOpt.abbrev}–${lastOpt.abbrev} de ${firstOpt.year}`
              : `${firstOpt.abbrev}/${firstOpt.year}–${lastOpt.abbrev}/${lastOpt.year}`;
        }
      }

      return {
        highlight: h,
        monthLabel,
        linkedServicesCount: linkedServices.length,
        usesAllMonthServices,
        stats: aggregateServicesWithContacts(linkedServices, linkedVisitors, !isTeamLeader),
      };
    });
  }, [highlights, scopedServices, activeVisitors, isTeamLeader]);

  // Exportar toda a aba do Dashboard para PDF estilo apresentação (Branco & Azul Claro)
  const handleDownloadPdf = async () => {
    try {
      setIsExportingPdf(true);
      await generateDashboardPdf({
        selectedMonthKey: selectedMonth,
        currentPeriodLabel,
        totalNewPeople,
        totalBaptisms,
        totalDecisionsJesus,
        monthlyGrowth,
        monthServicesCount: monthServices.length,
        chartData,
        bigNumbers: {
          scopeLabel: bigNumbersData.scopeLabel,
          stats: bigNumbersData.stats,
          volunteersCount: volunteers.length,
          eventsCount: bigNumbersData.eventsCount,
        },
        monthsFilterLabel,
        months: visibleMonths.map((m) => ({
          key: m.key,
          shortName: m.shortName,
          year: m.year,
          label: m.label,
          stats: monthlyStatsMap[m.key]?.stats || {
            celebracoes: 0,
            visitantes: 0,
            voluntarios: 0,
            reconciliacoes: 0,
            decisoes: 0,
            batismos: 0,
            participacoes: 0,
          },
          highlights: monthlyStatsMap[m.key]?.highlights || [],
        })),
        highlightSlides: highlightCardsData,
      });
    } catch (err) {
      console.error('Erro ao gerar PDF do Dashboard:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Modais de Destaque / Evento Especial
  const openCreateHighlightModal = (presetMonthKey?: string) => {
    const resolvedPreset =
      presetMonthKey === 'year-2026'
        ? '2026-12'
        : presetMonthKey === 'year-2027'
        ? '2027-01'
        : presetMonthKey || (selectedAnnualYear ? `${selectedAnnualYear}-12` : selectedMonth);
    setEditingHighlight(null);
    setFormTitle('');
    setFormMonthKey(resolvedPreset);
    setFormDescription('');
    setFormServiceIds([]);
    setHighlightError(null);
    setIsHighlightModalOpen(true);
  };

  const openEditHighlightModal = (h: DashboardHighlight) => {
    setEditingHighlight(h);
    setFormTitle(h.title);
    setFormMonthKey(h.monthKey);
    setFormDescription(h.description || '');
    setFormServiceIds(h.serviceIds || []);
    setHighlightError(null);
    setIsHighlightModalOpen(true);
  };

  const servicesForFormMonth = useMemo(() => {
    return scopedServices
      .filter((s) => s.service_date && s.service_date.startsWith(formMonthKey))
      .sort((a, b) => a.service_date.localeCompare(b.service_date));
  }, [scopedServices, formMonthKey]);

  const handleSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setHighlightError('Informe o nome da conferência, vigília ou evento especial.');
      return;
    }

    try {
      setIsSavingHighlight(true);
      setHighlightError(null);
      const res = await authFetch('/api/dashboard/highlights', {
        method: editingHighlight ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingHighlight?.id,
          monthKey: formMonthKey,
          title: formTitle.trim(),
          description: formDescription.trim(),
          serviceIds: formServiceIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setHighlightError(json.error || 'Erro ao salvar destaque.');
        return;
      }
      setIsHighlightModalOpen(false);
      await fetchHighlights();
    } catch {
      setHighlightError('Erro de conexão ao salvar destaque.');
    } finally {
      setIsSavingHighlight(false);
    }
  };

  const handleDeleteHighlight = async (id: string) => {
    try {
      const res = await authFetch(`/api/dashboard/highlights?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchHighlights();
      }
    } catch (err) {
      console.error('Erro ao remover destaque:', err);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8 rounded-3xl bg-gradient-to-b from-sky-50/70 via-white to-sky-50/50 p-3 sm:p-5 border border-sky-100">
      {/* Cabeçalho Branco e Azul Claro com Seletor de Período, Destaque e PDF */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <img
            src="/hangout-logo.jpg"
            alt="Hangout Nuvem"
            className="hidden sm:block h-12 w-12 rounded-2xl object-cover border-2 border-sky-200 shadow-xs shrink-0"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-slate-900 sm:text-2xl">Dashboard Principal</h2>
              <span className="rounded-full bg-sky-100 px-3 py-0.5 text-xs font-bold text-sky-800 border border-sky-200">
                {currentPeriodLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Acompanhamento em tempo real dos cultos por data, big numbers e destaques mensais
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-1.5 rounded-2xl border border-sky-300 bg-white px-4 py-2 text-xs font-bold text-sky-700 shadow-xs hover:bg-sky-50 transition-all active:scale-95 disabled:opacity-60"
          >
            {isExportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
            ) : (
              <FileDown className="h-3.5 w-3.5 text-sky-600" />
            )}
            <span>{isExportingPdf ? 'Gerando PDF...' : 'Baixar PDF'}</span>
          </button>

          {canManageHighlights && (
            <button
              type="button"
              onClick={() => openCreateHighlightModal(selectedMonth)}
              className="flex items-center gap-1.5 rounded-2xl bg-sky-500 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-sky-500/25 hover:bg-sky-600 transition-all active:scale-95"
            >
              <HangoutCloudIcon className="h-4 w-4 text-white" />
              <span>Destacar Evento / Conferência</span>
            </button>
          )}

          {/* Seletor de Período (Anual 2026/2027 e Mensal) */}
          <div className="flex items-center gap-2 bg-white rounded-2xl border border-sky-200 p-1.5 shadow-xs">
            <Calendar className="h-4 w-4 text-sky-600 ml-2" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-xl border-none bg-transparent py-1.5 pr-8 pl-1 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <optgroup label="Dados Anuais">
                {ANNUAL_OPTIONS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Meses de 2026">
                {PERIOD_OPTIONS.filter((p) => p.year === '2026').map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Meses de 2027">
                {PERIOD_OPTIONS.filter((p) => p.year === '2027').map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>
      </div>

      {/* 4 Indicadores Principais do Mês Selecionado (Branco e Azul Claro) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-sky-200/80 bg-white p-5 shadow-xs transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Novas Pessoas</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 border border-sky-100">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900 tracking-tight">{totalNewPeople}</p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            Visitantes acolhidos em {currentPeriodLabel}
          </p>
        </div>

        <div className="rounded-3xl border border-sky-200/80 bg-white p-5 shadow-xs transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Batismos</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-100">
              <Droplets className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900 tracking-tight">{totalBaptisms}</p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            Decisões por batismo no período
          </p>
        </div>

        <div className="rounded-3xl border border-sky-200/80 bg-white p-5 shadow-xs transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Aceitaram Jesus</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 border border-sky-200">
              <HangoutCloudIcon className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900 tracking-tight">{totalDecisionsJesus}</p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            Jovens que tiveram um encontro com Jesus
          </p>
        </div>

        <div className="rounded-3xl border border-sky-200/80 bg-white p-5 shadow-xs transition-all hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Crescimento Mensal</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-sky-600 border border-sky-100">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-black tracking-tight text-sky-700">
            {monthlyGrowth.value}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            Evolução em relação ao mês anterior
          </p>
        </div>
      </div>

      {/* Gráfico do Período */}
      <div className="rounded-3xl border border-sky-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-sky-100 gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-sky-600" />
              <span>Evolução dos Indicadores — {currentPeriodLabel}</span>
            </h3>
            <p className="text-xs text-slate-500">
              Demonstrativo de visitantes, membros, aceitaram Jesus, batismos e reconciliações em cada culto do mês
            </p>
          </div>
          <span className="text-xs font-bold text-sky-800 bg-sky-50 px-3 py-1 rounded-full border border-sky-200">
            Total de cultos no mês: {monthServices.length}
          </span>
        </div>

        <div className="h-72 w-full pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 20, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E0F2FE" />
              <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} />
              <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '1rem',
                  border: '1px solid #BAE6FD',
                  color: '#0F172A',
                  fontSize: '12px',
                  boxShadow: '0 10px 25px rgba(14, 165, 233, 0.12)',
                }}
                cursor={{ fill: 'rgba(224, 242, 254, 0.45)' }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Bar dataKey="visitantes" name="Novas Pessoas (Visitantes)" fill="#0284C7" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="membros" name="Membros Presentes" fill="#38BDF8" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="decisoes" name="Aceitaram Jesus" fill="#0EA5E9" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="batismos" name="Batismos" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={36} />
              <Bar dataKey="reconciliacoes" name="Reconciliações" fill="#7DD3FC" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODELO DEMONSTRATIVO 1: BIG NUMBERS (BRANCO & AZUL CLARO - DADOS REAIS) */}
      {/* ========================================================================= */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-sky-100/90 via-white to-sky-50 p-6 sm:p-8 text-slate-900 shadow-sm border-2 border-sky-200">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row pb-6 border-b border-sky-200/80">
          <div className="text-center sm:text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase tracking-widest text-sky-700 border border-sky-200 shadow-2xs">
              <HangoutCloudIcon className="h-3.5 w-3.5 text-sky-500" />
              Demonstrativo Oficial Hangout
            </span>
            <h3 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-sky-900">
              Big numbers <span className="text-sky-600 font-bold text-lg sm:text-2xl">({bigNumbersData.scopeLabel})</span>
            </h3>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-white/90 border border-sky-200 p-1.5 shadow-2xs">
            {(
              [
                { key: 'all', label: 'Acumulado Total' },
                { key: '2026', label: '2026' },
                { key: '2027', label: '2027' },
                { key: 'month', label: 'Mês Atual' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setBigNumbersScope(opt.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  bigNumbersScope === opt.key
                    ? 'bg-sky-500 text-white shadow-xs'
                    : 'text-sky-800 hover:bg-sky-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grade estilo Big Numbers (7 cards brancos com borda azul claro) */}
        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2 rounded-2xl border-2 border-sky-300 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              Recebemos{' '}
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.stats.participacoes.toLocaleString('pt-BR')}
              </strong>{' '}
              <strong className="text-slate-900">participações</strong> nos cultos.
            </p>
          </div>

          <div className="lg:col-span-2 rounded-2xl border-2 border-sky-300 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.stats.visitantes.toLocaleString('pt-BR')}
              </strong>{' '}
              <strong className="text-slate-900">visitantes</strong> passaram pelo Hangout.
            </p>
          </div>

          <div className="lg:col-span-2 rounded-2xl border-2 border-sky-300 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              Hoje, somos{' '}
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {volunteers.length.toLocaleString('pt-BR')}
              </strong>{' '}
              <strong className="text-slate-900">voluntários</strong> cadastrados.
            </p>
          </div>

          <div className="lg:col-span-3 rounded-2xl border-2 border-sky-400 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.stats.decisoes.toLocaleString('pt-BR')}
              </strong>{' '}
              jovens tiveram um <strong className="text-slate-900">encontro com Jesus</strong>.
            </p>
            <span className="mt-1 text-[11px] font-bold text-sky-600">
              Jovens que aceitaram Jesus no período
            </span>
          </div>

          <div className="lg:col-span-3 rounded-2xl border-2 border-sky-300 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              Celebramos o <strong className="text-slate-900">retorno de{' '}
              <span className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.stats.reconciliacoes.toLocaleString('pt-BR')}
              </span>
              </strong>{' '}
              filhos.
            </p>
          </div>

          <div className="lg:col-span-3 rounded-2xl border-2 border-sky-300 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.stats.batismos.toLocaleString('pt-BR')}
              </strong>{' '}
              jovens foram <strong className="text-slate-900">batizados</strong>, confirmando publicamente sua fé.
            </p>
          </div>

          <div className="lg:col-span-3 rounded-2xl border-2 border-sky-300 bg-white px-5 py-5 text-center flex flex-col justify-center shadow-xs">
            <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
              Tivemos{' '}
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.stats.celebracoes.toLocaleString('pt-BR')}
              </strong>{' '}
              {bigNumbersData.stats.celebracoes === 1 ? 'celebração' : 'celebrações'} e{' '}
              <strong className="text-xl sm:text-2xl font-black text-sky-700">
                {bigNumbersData.eventsCount}
              </strong>{' '}
              {bigNumbersData.eventsCount === 1 ? 'evento especial destacado' : 'eventos especiais destacados'}.
            </p>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* MODELO DEMONSTRATIVO 2: MONTHS (BRANCO & AZUL CLARO + SETAS + NUVEM)      */}
      {/* ========================================================================= */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-white via-sky-50/90 to-sky-100/80 p-6 sm:p-8 text-slate-900 shadow-sm border-2 border-sky-200">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-6 border-b border-sky-200/80">
          <div>
            <div className="flex items-center gap-2">
              <HangoutCloudIcon className="h-5 w-5 text-sky-500" />
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight lowercase text-sky-900">months</h3>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Consolidação automática por mês pela data do culto — meses com conferências ou eventos recebem destaque visual
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-sky-500 px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
              <Calendar className="h-3.5 w-3.5" />
              <span>Ano {activePeriodYear}</span>
            </span>

            {canManageHighlights && (
              <button
                type="button"
                onClick={() => openCreateHighlightModal(selectedMonth)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3 py-2 text-xs font-bold text-sky-700 hover:bg-sky-500 hover:text-white transition-all shadow-2xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Evento / Conferência</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
          {visibleMonths.map((m) => {
            const entry = monthlyStatsMap[m.key] || {
              stats: {
                celebracoes: 0,
                visitantes: 0,
                voluntarios: 0,
                reconciliacoes: 0,
                decisoes: 0,
                batismos: 0,
                participacoes: 0,
              },
              highlights: [],
            };
            const { stats, highlights: mHighlights } = entry;
            const hasHighlight = mHighlights.length > 0;
            const isSelectedCard = selectedMonth === m.key;

            return (
              <div key={m.key} className="flex flex-col">
                {/* Cabeçalho do mês (estilo Slide 3 em azul claro) */}
                <div className="mb-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(m.key)}
                    className="flex items-baseline gap-2 text-left group"
                    title={`Filtrar gráfico superior para ${m.label}`}
                  >
                    <span className="text-xl sm:text-2xl font-black tracking-tight lowercase text-sky-800 group-hover:underline">
                      {m.shortName}
                    </span>
                    <span className="text-[11px] font-bold text-sky-600">{m.year}</span>
                    {isSelectedCard && (
                      <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[10px] font-black uppercase text-white">
                        Selecionado
                      </span>
                    )}
                  </button>

                  {canManageHighlights && (
                    <button
                      type="button"
                      onClick={() => openCreateHighlightModal(m.key)}
                      className="rounded-lg border border-sky-300 bg-white px-2 py-1 text-[10px] font-bold text-sky-700 hover:bg-sky-500 hover:text-white transition-colors"
                      title={`Adicionar conferência ou destaque em ${m.label}`}
                    >
                      + Destaque
                    </button>
                  )}
                </div>

                {/* Caixa branca emoldurada com azul claro dos 7 indicadores do mês */}
                <div
                  className={`rounded-2xl border-2 px-4 py-3.5 transition-all bg-white shadow-xs ${
                    hasHighlight
                      ? 'border-sky-500 ring-2 ring-sky-300/60 shadow-sky-200/50'
                      : 'border-sky-200'
                  }`}
                >
                  <div className="space-y-1 text-xs sm:text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Celebrações:</span>
                      <span className="font-black tabular-nums text-slate-900">{stats.celebracoes}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Visitantes:</span>
                      <span className="font-black tabular-nums text-slate-900">{stats.visitantes}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Voluntários:</span>
                      <span className="font-black tabular-nums text-slate-900">{stats.voluntarios}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Reconciliações:</span>
                      <span className="font-black tabular-nums text-slate-900">{stats.reconciliacoes}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Aceitaram Jesus:</span>
                      <span className="font-black tabular-nums text-slate-900">{stats.decisoes}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Batismos:</span>
                      <span className="font-black tabular-nums text-slate-900">{stats.batismos}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between border-t border-sky-100 pt-1.5 font-bold">
                      <span className="text-sky-900">Participações nos cultos:</span>
                      <span className="text-sm font-black tabular-nums text-sky-700">
                        {stats.participacoes.toLocaleString('pt-BR')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Callouts com setinha curva + nuvem Hangout apontando o evento do mês */}
                {hasHighlight && (
                  <div className="mt-2.5 space-y-1.5 pl-2">
                    {mHighlights.map((h) => (
                      <div key={h.id} className="flex items-start justify-between gap-2 group">
                        <div className="flex items-start gap-2">
                          <svg
                            width="28"
                            height="24"
                            viewBox="0 0 28 24"
                            fill="none"
                            className="shrink-0 text-sky-500 -mt-1"
                            aria-hidden="true"
                          >
                            <path
                              d="M4 2C4 13 10 18 24 18"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                            <path
                              d="M19 13L25 18L19 22"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <div>
                            <span className="inline-flex items-center gap-1.5 text-xs font-black text-sky-800">
                              <HangoutCloudIcon className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                              <span>{h.title}</span>
                            </span>
                            {h.description && (
                              <p className="text-[11px] text-slate-600 leading-snug">{h.description}</p>
                            )}
                          </div>
                        </div>

                        {canManageHighlights && (
                          <div className="flex items-center gap-1 shrink-0 opacity-85 hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => openEditHighlightModal(h)}
                              className="rounded p-1 text-sky-700 hover:bg-sky-100"
                              title="Editar destaque"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteHighlight(h.id)}
                              className="rounded p-1 text-sky-700 hover:bg-sky-100"
                              title="Remover destaque"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* MODELO DEMONSTRATIVO 3: CULTOS & CONFERÊNCIAS EM DESTAQUE (SLIDE 1)       */}
      {/* ========================================================================= */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <HangoutCloudIcon className="h-5 w-5 text-sky-500" />
              <span>Cultos, Conferências &amp; Séries em Destaque</span>
            </h3>
            <p className="text-xs text-slate-500">
              Visual demonstrativo dos cultos marcados como destaque (explicando os picos de público e frutos do mês)
            </p>
          </div>
          {canManageHighlights && (
            <button
              type="button"
              onClick={() => openCreateHighlightModal(selectedMonth)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-sky-700 hover:bg-sky-50 shadow-2xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar Destaque</span>
            </button>
          )}
        </div>

        {loadingHighlights ? (
          <div className="flex items-center justify-center rounded-3xl border border-sky-200 bg-white p-10">
            <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
          </div>
        ) : highlightCardsData.length === 0 ? (
          <div className="rounded-3xl bg-gradient-to-br from-sky-50 via-white to-sky-100/80 p-8 text-center text-slate-800 shadow-xs border-2 border-sky-200">
            <HangoutCloudIcon className="mx-auto h-12 w-12 text-sky-500" />
            <h4 className="mt-3 text-xl font-black text-sky-900">
              Espaço reservado para suas próximas Conferências e Cultos Especiais
            </h4>
            <p className="mx-auto mt-1.5 max-w-xl text-xs sm:text-sm text-slate-600 leading-relaxed">
              Nenhum dado antigo foi copiado. Quando acontecer uma conferência, vigília ou culto em destaque nos próximos meses, clique em{' '}
              <strong className="text-sky-700">&ldquo;Destacar Evento / Conferência&rdquo;</strong> (ou na nuvem do Hangout dentro dos{' '}
              <strong className="text-sky-700">Dados de Cultos</strong>) para exibir o painel visual completo com setas e frutos aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {highlightCardsData.map(({ highlight: h, monthLabel, linkedServicesCount, usesAllMonthServices, stats: eventStats }) => (
              <div
                key={h.id}
                className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-100/90 via-white to-sky-50 p-6 sm:p-10 text-slate-900 shadow-sm border-2 border-sky-300"
              >
                {/* Ações rápidas */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-sky-200 px-3 py-1 text-[11px] font-bold text-sky-800 shadow-2xs">
                    <HangoutCloudIcon className="h-3.5 w-3.5 text-sky-500" />
                    <span>
                      {monthLabel} • {usesAllMonthServices ? 'Todos os cultos do mês' : `${linkedServicesCount} culto(s) selecionado(s)`}
                    </span>
                  </span>

                  {canManageHighlights && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditHighlightModal(h)}
                        className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-[11px] font-bold text-sky-700 hover:bg-sky-500 hover:text-white transition-colors"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHighlight(h.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-sky-100 transition-colors"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remover</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Título Central + Setas Curvas (Modelo Slide 1 em Branco & Azul Claro) */}
                <div className="text-center">
                  <h4 className="text-2xl sm:text-4xl font-black tracking-tight text-sky-900">{h.title}</h4>
                  {h.description && (
                    <p className="mt-1 text-xs sm:text-sm text-slate-600">{h.description}</p>
                  )}
                </div>

                {/* Setas SVG decorativas desktop */}
                <div className="hidden md:flex justify-center gap-24 -mt-1 mb-2 pointer-events-none" aria-hidden="true">
                  <svg width="96" height="58" viewBox="0 0 96 58" fill="none" className="text-sky-500">
                    <path
                      d="M90 4C90 36 52 44 10 44"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M20 35L7 44L20 53"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <svg width="96" height="58" viewBox="0 0 96 58" fill="none" className="text-sky-500">
                    <path
                      d="M6 4C6 36 44 44 86 44"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M76 35L89 44L76 53"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                {/* Cards emoldurados brancos com azul claro */}
                <div className="mt-4 md:mt-0 grid grid-cols-1 gap-4 md:grid-cols-12 items-start">
                  {/* Esquerda */}
                  <div className="md:col-span-4 rounded-2xl border-2 border-sky-400 bg-white px-5 py-4 text-center shadow-xs">
                    <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
                      <strong className="text-xl sm:text-2xl font-black text-sky-700">
                        {eventStats.participacoes.toLocaleString('pt-BR')}
                      </strong>{' '}
                      participações em <br />
                      <strong className="text-slate-900">{h.title}</strong>.
                    </p>
                  </div>

                  {/* Centro */}
                  <div className="md:col-span-4 space-y-3">
                    <div className="rounded-2xl border-2 border-sky-400 bg-white px-5 py-4 text-center shadow-xs">
                      <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
                        <strong className="text-xl sm:text-2xl font-black text-sky-700">
                          {eventStats.reconciliacoes.toLocaleString('pt-BR')}
                        </strong>{' '}
                        {eventStats.reconciliacoes === 1 ? 'reconciliação' : 'reconciliações'} com o amor de{' '}
                        <strong className="text-slate-900">Deus</strong>.
                      </p>
                    </div>

                    <div className="rounded-2xl border-2 border-sky-400 bg-white px-5 py-4 text-center shadow-xs">
                      <p className="text-sm sm:text-base font-medium leading-snug text-slate-700">
                        Tivemos{' '}
                        <strong className="text-xl sm:text-2xl font-black text-sky-700">
                          {eventStats.decisoes.toLocaleString('pt-BR')}
                        </strong>{' '}
                        {eventStats.decisoes === 1 ? 'decisão' : 'decisões'} por Jesus e{' '}
                        <strong className="text-xl sm:text-2xl font-black text-sky-700">
                          {eventStats.batismos.toLocaleString('pt-BR')}
                        </strong>{' '}
                        {eventStats.batismos === 1 ? 'batismo' : 'batismos'} nas águas.
                      </p>
                    </div>
                  </div>

                  {/* Direita */}
                  <div className="md:col-span-4 space-y-3">
                    <div className="rounded-2xl border-2 border-sky-400 bg-white px-5 py-3.5 text-center shadow-xs">
                      <p className="text-sm sm:text-base font-bold text-slate-800">
                        <span className="text-xl font-black text-sky-700">{eventStats.celebracoes}</span>{' '}
                        {eventStats.celebracoes === 1 ? 'culto / noite especial' : 'cultos / noites especiais'}
                      </p>
                    </div>

                    <div className="rounded-2xl border-2 border-sky-400 bg-white px-5 py-3.5 text-center shadow-xs">
                      <p className="text-sm sm:text-base font-bold text-slate-800">
                        <span className="text-xl font-black text-sky-700">{eventStats.visitantes}</span> visitantes
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* MODAL: ADICIONAR / EDITAR DESTAQUE (CONFERÊNCIA / CULTO ESPECIAL)         */}
      {/* ========================================================================= */}
      {isHighlightModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-sky-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500 text-white shadow-xs">
                  <HangoutCloudIcon className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {editingHighlight ? 'Editar Destaque / Conferência' : 'Destacar Evento / Conferência'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Destaca o mês com seta explicativa e gera o painel especial do evento
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHighlightModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHighlight} className="mt-4 space-y-4">
              {highlightError && (
                <div className="rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2.5 text-xs font-bold text-sky-900">
                  {highlightError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Nome do Evento / Conferência *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Conferência Outside, Revival Night..."
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mês Correspondente *
                  </label>
                  <select
                    value={formMonthKey}
                    onChange={(e) => {
                      setFormMonthKey(e.target.value);
                      setFormServiceIds([]);
                    }}
                    className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-3 py-2.5 text-xs font-bold text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                  >
                    {PERIOD_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Observação / Motivo do Destaque (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Aumento de público devido à conferência de jovens"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full rounded-xl border border-sky-200 bg-sky-50/40 px-3 py-2.5 text-xs font-medium text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Vincular Cultos Específicos deste Mês (opcional)
                </label>
                {servicesForFormMonth.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 p-3 text-[11px] text-slate-500">
                    Ainda não há cultos lançados em {PERIOD_OPTIONS.find((p) => p.key === formMonthKey)?.label}. Você pode salvar o destaque no mês agora e vincular cultos quando eles acontecerem.
                  </p>
                ) : (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-sky-200 p-2">
                    {servicesForFormMonth.map((svc) => {
                      const checked = formServiceIds.includes(svc.id);
                      const dLabel = new Date(svc.service_date + 'T00:00:00').toLocaleDateString('pt-BR');
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() =>
                            setFormServiceIds((prev) =>
                              prev.includes(svc.id) ? prev.filter((id) => id !== svc.id) : [...prev, svc.id]
                            )
                          }
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            checked
                              ? 'bg-sky-100 text-sky-900 border border-sky-300'
                              : 'hover:bg-sky-50 text-slate-700'
                          }`}
                        >
                          <span>
                            {dLabel} — {svc.service_name || 'Culto'} ({(svc.members_attendance || 0) + (svc.total_visitors || 0)} part.)
                          </span>
                          {checked && <Check className="h-3.5 w-3.5 shrink-0 text-sky-700" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-sky-100">
                <button
                  type="button"
                  onClick={() => setIsHighlightModalOpen(false)}
                  className="rounded-xl border border-sky-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-sky-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingHighlight}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-600 disabled:opacity-60"
                >
                  {isSavingHighlight ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <HangoutCloudIcon className="h-3.5 w-3.5 text-white" />
                  )}
                  <span>{editingHighlight ? 'Salvar Alterações' : 'Salvar Destaque'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
