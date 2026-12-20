'use client';

import { servicePresence } from '@/lib/servicePresence';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { authFetch } from '@/lib/supabase/authFetch';
import { useAuth } from '@/context/AuthContext';
import { extractVisitorRegionMeta } from '@/lib/visitorRegion';
import { generateOutsidePdf, type OutsideOrgChart } from '@/lib/outsidePdfExport';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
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
/** Revival Night agora é calculado automaticamente (1º culto de cada mês), então destaques antigos com esse nome são ignorados */
function isRevivalHighlight(h: DashboardHighlight): boolean {
  return /revival/i.test(h.title || '');
}

function aggregateServicesWithContacts(
  serviceList: Service[],
  visitorList: ServiceVisitor[] = [],
  includeVisitorFallback = true
): AggregatedMetrics {
  const byDate: Record<
    string,
    {
      date: string;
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
        date: dateKey,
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
      // Um mesmo contato pode contar em mais de uma opção (ex: visitante e aceitou Jesus)
      for (const t of meta.contact_types) {
        if (t === 'aceitou_jesus') bucket.capDecisoes += 1;
        else if (t === 'batismo') bucket.capBatismos += 1;
        else if (t === 'reconciliacao') bucket.capReconciliacoes += 1;
        else bucket.capVisitantes += 1;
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
        participacoes: acc.participacoes + servicePresence(b.date, b.members, visitantes),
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

  // iGrupos: quantidade atual de grupos por cidade (mesmas cidades cadastradas na aba iGrupos)
  const [igroupCities, setIgroupCities] = useState<{ city: string; count: number }[] | null>(null);
  const [igroupTotal, setIgroupTotal] = useState<number>(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/igroups', { cache: 'no-store' });
        if (!res.ok) return; // perfis sem acesso aos iGrupos não veem a seção
        const data = await res.json();
        const groups: { city?: string }[] = Array.isArray(data.groups) ? data.groups : [];
        const cities: string[] = Array.isArray(data.cities) ? data.cities : [];
        const counts = new Map<string, number>();
        const norm = (c: string) => c.trim().toLowerCase();
        for (const c of cities) counts.set(norm(c), 0);
        for (const g of groups) {
          if (!g.city) continue;
          counts.set(norm(g.city), (counts.get(norm(g.city)) || 0) + 1);
        }
        const labelFor = (key: string) =>
          cities.find((c) => norm(c) === key) || groups.find((g) => g.city && norm(g.city) === key)?.city || key;
        // No Dashboard aparecem só Cachoeirinha e Gravataí
        const SHOWN_CITIES = ['cachoeirinha', 'gravataí'];
        const list = SHOWN_CITIES.map((key) => ({ city: labelFor(key) === key ? key.charAt(0).toUpperCase() + key.slice(1) : labelFor(key), count: counts.get(key) || 0 }));
        if (!cancelled) {
          setIgroupCities(list);
          setIgroupTotal(list.reduce((acc, c) => acc + c.count, 0));
        }
      } catch {
        // seção opcional
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Organograma Outside: montado a partir da aba Estrutura da Liderança
  const [orgChart, setOrgChart] = useState<OutsideOrgChart | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/leadership?scope=tree', { cache: 'no-store' });
        if (!res.ok) return; // só quem tem acesso à Estrutura da Liderança vê o organograma
        const data = await res.json();
        const pastors: { name: string; title?: string }[] = Array.isArray(data.pastors) ? data.pastors : [];
        const couples: { names: string; ministries?: string[] }[] = Array.isArray(data.councilCouples) ? data.councilCouples : [];
        const customs: { name: string }[] = Array.isArray(data.customMinistries) ? data.customMinistries : [];
        const treeLeaders: Record<string, { name: string }[]> = data.treeLeaders && typeof data.treeLeaders === 'object' ? data.treeLeaders : {};

        // Conselho: cada pessoa dos casais aparece separada
        const council: string[] = [];
        for (const c of couples) {
          for (const n of String(c.names || '').split(/\s*&\s*/)) {
            const name = n.trim();
            if (name && !council.some((x) => x.toLowerCase() === name.toLowerCase())) council.push(name);
          }
        }

        // Ministérios na mesma ordem da Estrutura da Liderança (oficiais + exclusivos)
        const names: string[] = [];
        for (const m of [...OFFICIAL_MINISTRIES.map((o) => o.name), ...customs.map((c) => c.name)]) {
          if (m && !names.some((x) => x.toLowerCase() === m.toLowerCase())) names.push(m);
        }
        for (const key of Object.keys(treeLeaders)) {
          if (!names.some((x) => x.toLowerCase() === key.toLowerCase())) names.push(key);
        }
        const ministries = names
          .map((name) => {
            const leaders = (treeLeaders[name] || []).map((l) => l.name).filter(Boolean);
            const heads = couples
              .filter((c) => (c.ministries || []).some((m) => m.toLowerCase() === name.toLowerCase()))
              .map((c) => String(c.names || '').replace(/\s*&\s*/g, ' e '))
              .join(', ');
            return { name, leaders, heads: heads || undefined };
          })
          .filter((m) => m.leaders.length > 0 || m.heads);

        if (!cancelled && (pastors.length > 0 || council.length > 0 || ministries.length > 0)) {
          setOrgChart({ pastors: pastors.map((p) => ({ name: p.name, title: p.title })), council, ministries });
        }
      } catch {
        // seção opcional
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Eventos especiais do mês (Copa do Mundo, conferências etc.) — aparecem só como adendo no mês
  const eventHighlights = useMemo(() => highlights.filter((h) => !isRevivalHighlight(h)), [highlights]);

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
      (acc, s) => acc + servicePresence(s.service_date, s.members_attendance || 0, s.total_visitors || 0),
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
    let targetHighlights = eventHighlights;
    let scopeLabel = 'Acumulado Geral';

    if (bigNumbersScope === '2026') {
      targetServices = scopedServices.filter((s) => s.service_date?.startsWith('2026-'));
      targetVisitors = activeVisitors.filter((v) => v.visit_date?.startsWith('2026-'));
      targetHighlights = eventHighlights.filter((h) => h.monthKey.startsWith('2026-'));
      scopeLabel = 'Ano 2026';
    } else if (bigNumbersScope === '2027') {
      targetServices = scopedServices.filter((s) => s.service_date?.startsWith('2027-'));
      targetVisitors = activeVisitors.filter((v) => v.visit_date?.startsWith('2027-'));
      targetHighlights = eventHighlights.filter((h) => h.monthKey.startsWith('2027-'));
      scopeLabel = 'Ano 2027';
    } else if (bigNumbersScope === 'month') {
      targetServices = monthServices;
      targetVisitors = monthVisitors;
      targetHighlights = selectedAnnualYear
        ? eventHighlights.filter((h) => h.monthKey.startsWith(`${selectedAnnualYear}-`))
        : eventHighlights.filter((h) => h.monthKey === selectedMonth);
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
    eventHighlights,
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
      const mHighlights = eventHighlights.filter((h) => h.monthKey === opt.key);
      map[opt.key] = {
        stats: aggregateServicesWithContacts(mServices, mVisitors, !isTeamLeader),
        highlights: mHighlights,
      };
    }
    return map;
  }, [scopedServices, activeVisitors, eventHighlights, isTeamLeader]);

  const monthsFilterLabel = `Ano ${activePeriodYear} (Jan–Dez)`;

  // Revival Night automático: o 1º culto de cada mês do ano selecionado é sempre uma Revival Night
  const revivalNightData = useMemo(() => {
    const firstDateByMonth: Record<string, string> = {};
    for (const s of scopedServices) {
      if (!s.service_date || !s.service_date.startsWith(`${activePeriodYear}-`)) continue;
      const mk = s.service_date.slice(0, 7);
      if (!firstDateByMonth[mk] || s.service_date < firstDateByMonth[mk]) {
        firstDateByMonth[mk] = s.service_date;
      }
    }
    const revivalDates = new Set(Object.values(firstDateByMonth));
    const revivalServices = scopedServices.filter((s) => s.service_date && revivalDates.has(s.service_date));
    const revivalVisitors = activeVisitors.filter((v) => v.visit_date && revivalDates.has(v.visit_date));

    const nights = Object.keys(firstDateByMonth)
      .sort()
      .map((mk) => {
        const date = firstDateByMonth[mk];
        const opt = PERIOD_OPTIONS.find((p) => p.key === mk);
        return {
          monthKey: mk,
          monthAbbrev: opt?.abbrev || mk,
          dateLabel: new Date(date + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
          stats: aggregateServicesWithContacts(
            revivalServices.filter((s) => s.service_date === date),
            revivalVisitors.filter((v) => v.visit_date === date),
            !isTeamLeader
          ),
        };
      });

    return {
      count: nights.length,
      nights,
      stats: aggregateServicesWithContacts(revivalServices, revivalVisitors, !isTeamLeader),
    };
  }, [scopedServices, activeVisitors, activePeriodYear, isTeamLeader]);

  // Slide do Revival Night para o PDF
  const highlightCardsData = useMemo(() => {
    if (revivalNightData.count === 0) return [];
    return [
      {
        highlight: {
          id: 'revival-night-auto',
          monthKey: `${activePeriodYear}-01`,
          title: 'Revival Night',
          description: 'Primeiro culto de cada mês',
          serviceIds: [],
          created_at: '',
        } as DashboardHighlight,
        monthLabel: `Ano ${activePeriodYear}`,
        linkedServicesCount: revivalNightData.count,
        usesAllMonthServices: false,
        headerTitle: 'Revival Night',
        subtitle: `Ano ${activePeriodYear} • ${revivalNightData.count} ${revivalNightData.count === 1 ? 'Revival Night' : 'Revival Nights'} (1º culto de cada mês)`,
        stats: revivalNightData.stats,
      },
    ];
  }, [revivalNightData, activePeriodYear]);

  // Baixar o Dashboard em PDF no mesmo visual do modelo (inclui iGrupos e Organograma)
  const handleDownloadPdf = async () => {
    try {
      setIsExportingPdf(true);
      await generateOutsidePdf({
        fileName: `Hangout - Resultados ${activePeriodYear}.pdf`,
        bigNumbers: {
          scopeLabel: bigNumbersData.scopeLabel,
          stats: bigNumbersData.stats,
          volunteersCount: volunteers.length,
          eventsCount: bigNumbersData.eventsCount,
        },
        year: activePeriodYear,
        months: visibleMonths.map((m) => {
          const entry = monthlyStatsMap[m.key];
          return {
            shortName: m.shortName,
            year: m.year,
            tags: (entry?.highlights || []).map((h) => h.title),
            stats: entry?.stats || {
              celebracoes: 0,
              visitantes: 0,
              voluntarios: 0,
              reconciliacoes: 0,
              decisoes: 0,
              batismos: 0,
              participacoes: 0,
            },
          };
        }),
        revival: revivalNightData.count > 0 ? { count: revivalNightData.count, stats: revivalNightData.stats } : null,
        igrupos: igroupCities && igroupCities.length > 0 ? { total: igroupTotal, cities: igroupCities } : null,
        orgChart,
      });
    } catch (err) {
      console.error('Erro ao gerar PDF do Dashboard:', err);
      alert('Não foi possível gerar o PDF. Tente novamente.');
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

  // Paleta do modelo "Hangout | Resultados" (azul Outside + branco)
  const OTSD_BG = '#0268A0';
  const cardCls = 'rounded-lg border-[1.5px] border-white/90';

  const monthEntryFor = (key: string) =>
    monthlyStatsMap[key] || {
      stats: { celebracoes: 0, visitantes: 0, voluntarios: 0, reconciliacoes: 0, decisoes: 0, batismos: 0, participacoes: 0 },
      highlights: [] as DashboardHighlight[],
    };

  return (
    <div className="space-y-4 pb-20 lg:pb-8">
      {/* Barra de controles (período, PDF e eventos do mês) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">Dashboard</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Resultados do Outside — {currentPeriodLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all active:scale-95 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {isExportingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
            <span>{isExportingPdf ? 'Gerando PDF...' : 'Baixar PDF'}</span>
          </button>

          {canManageHighlights && (
            <button
              type="button"
              onClick={() => openCreateHighlightModal(selectedMonth)}
              className="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all active:scale-95 hover:opacity-90"
              style={{ backgroundColor: OTSD_BG }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Evento do Mês</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900">
            <Calendar className="h-4 w-4 text-slate-500" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border-none bg-transparent py-1 pr-7 pl-1 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer dark:text-slate-100"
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

      {/* Apresentação no estilo do modelo */}
      <div className="overflow-hidden rounded-3xl text-white shadow-sm" style={{ backgroundColor: OTSD_BG }}>
        {/* ============ CAPA ============ */}
        <section className="relative px-6 py-12 sm:px-12 sm:py-16">
          <HangoutCloudIcon className="absolute left-1/2 top-5 h-7 w-7 -translate-x-1/2 text-white" />
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
            <h2 className="text-center text-5xl font-bold tracking-tight sm:text-6xl lg:text-7xl">Month otsd</h2>
            <div className="space-y-5">
              <p className="text-base leading-snug sm:text-xl">
                Uma plataforma de <strong>métricas</strong> criada pelo Hangout para o <strong>Outside</strong>, com o
                propósito de levantar uma geração profética, organizada e intencional, preparada para influenciar as{' '}
                <strong>sete esferas</strong> da sociedade e expandir o Reino de Deus com unidade, excelência e estratégia.
              </p>
              <div className="flex items-center gap-4">
                <p className={`${cardCls} max-w-xs px-3 py-2.5 text-[11px] leading-relaxed text-white/95`}>
                  O Outside é mais do que um movimento jovem, é um estilo de vida que se recusa a viver no raso.
                  Escolhemos pensar e agir fora do padrão do mundo, com ousadia, fé e propósito, seguindo a nuvem —
                  atentos à presença e à direção de Deus, dispostos a ir para onde Ele nos conduzir.
                </p>
                <svg width="80" height="56" viewBox="0 0 80 56" fill="none" className="hidden shrink-0 sm:block" aria-hidden="true">
                  <path d="M70 4C76 28 56 44 8 42" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M17 34L7 42L17 50" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* ============ BIG NUMBERS ============ */}
        <section className="relative border-t border-white/15 px-6 py-10 sm:px-12">
          <HangoutCloudIcon className="absolute right-6 top-6 h-6 w-6 text-white sm:right-12" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">Big numbers ({bigNumbersData.scopeLabel})</h3>
              <p className="text-xs text-white/85">Consolidado oficial de vidas, participações, voluntariado e celebrações</p>
            </div>
            <div className="flex flex-wrap gap-1.5 sm:mr-10">
              {(
                [
                  { key: 'all', label: 'Acumulado' },
                  { key: '2026', label: '2026' },
                  { key: '2027', label: '2027' },
                  { key: 'month', label: 'Período selecionado' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setBigNumbersScope(opt.key)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    bigNumbersScope === opt.key ? 'border-white bg-white text-[#0268A0]' : 'border-white/60 text-white hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { value: bigNumbersData.stats.participacoes.toLocaleString('pt-BR'), label: 'participações nos cultos recebidas' },
              { value: bigNumbersData.stats.visitantes.toLocaleString('pt-BR'), label: 'visitantes passaram pelo Hangout' },
              { value: volunteers.length.toLocaleString('pt-BR'), label: 'voluntários cadastrados hoje' },
            ].map((c) => (
              <div key={c.label} className={`${cardCls} px-4 py-5 text-center`}>
                <p className="text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">{c.value}</p>
                <p className="mt-1.5 text-xs font-semibold">{c.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { value: bigNumbersData.stats.decisoes.toLocaleString('pt-BR'), label: 'jovens tiveram um encontro com Jesus (Aceitaram Jesus)' },
              { value: bigNumbersData.stats.reconciliacoes.toLocaleString('pt-BR'), label: 'filhos celebrados no retorno (Reconciliações)' },
              { value: bigNumbersData.stats.batismos.toLocaleString('pt-BR'), label: 'jovens foram batizados, confirmando sua fé' },
            ].map((c) => (
              <div key={c.label} className={`${cardCls} flex flex-col items-center justify-center px-3 py-5 text-center`}>
                <p className="text-4xl font-bold tracking-tight tabular-nums">{c.value}</p>
                <p className="mt-1.5 text-[11px] font-semibold leading-snug">{c.label}</p>
              </div>
            ))}
            <div className={`${cardCls} flex flex-col items-center justify-center px-3 py-5 text-center`}>
              <p className="flex items-center gap-2 text-4xl font-bold tracking-tight tabular-nums">
                <span>{bigNumbersData.stats.celebracoes}</span>
                <span className="h-9 w-[3px] rounded bg-white" />
                <span>{bigNumbersData.eventsCount}</span>
              </p>
              <p className="mt-1.5 text-[11px] font-semibold leading-snug">
                {bigNumbersData.stats.celebracoes === 1 ? 'celebração' : 'celebrações'} e {bigNumbersData.eventsCount}{' '}
                {bigNumbersData.eventsCount === 1 ? 'evento especial destacado' : 'eventos especiais destacados'}
              </p>
            </div>
          </div>
        </section>

        {/* ============ MONTHS ============ */}
        <section className="border-t border-white/15 px-6 py-10 sm:px-12">
          <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">months</h3>
          <p className="text-xs text-white/85">Consolidação mensal por data de culto — Ano {activePeriodYear} (Jan–Dez)</p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleMonths.map((m) => {
              const { stats, highlights: mHighlights } = monthEntryFor(m.key);
              const isSelected = selectedMonth === m.key;
              return (
                <div
                  key={m.key}
                  className={`${cardCls} group flex flex-col px-3.5 py-3 ${isSelected ? 'ring-2 ring-white/70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMonth(m.key)}
                      className="flex items-baseline gap-1.5 text-left hover:underline"
                      title={`Selecionar ${m.label}`}
                    >
                      <span className="text-lg font-bold lowercase">{m.shortName}</span>
                      <span className="text-[10px] font-semibold text-white/85">{m.year}</span>
                    </button>

                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {mHighlights.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => canManageHighlights && openEditHighlightModal(h)}
                          className={`rounded-md border border-white/90 px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                            canManageHighlights ? 'hover:bg-white/15 cursor-pointer' : 'cursor-default'
                          }`}
                          title={h.description ? `${h.title} — ${h.description}` : h.title}
                        >
                          {h.title}
                        </button>
                      ))}
                      {canManageHighlights && (
                        <button
                          type="button"
                          onClick={() => openCreateHighlightModal(m.key)}
                          className="rounded-md border border-white/50 p-0.5 text-white/80 opacity-0 transition-opacity hover:bg-white/15 group-hover:opacity-100 focus:opacity-100"
                          title={`Adicionar evento em ${m.label}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-1 space-y-0 text-[11px] leading-[1.35] text-white/95">
                    <p>Celebrações:{stats.celebracoes}</p>
                    <p>Visitantes:{stats.visitantes}</p>
                    <p>Voluntários:{stats.voluntarios}</p>
                    <p>Reconciliações:{stats.reconciliacoes}</p>
                    <p>Aceitaram Jesus:{stats.decisoes}</p>
                    <p>Batismos:{stats.batismos}</p>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                    <span>Participações nos cultos:</span>
                    <span className="tabular-nums">{stats.participacoes.toLocaleString('pt-BR')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ============ REVIVAL NIGHT (1º culto de cada mês, automático) ============ */}
        <section className="border-t border-white/15 px-6 py-10 sm:px-12">
          <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">Revival Night</h3>
          <p className="text-xs text-white/85">
            Primeiro culto de cada mês — calculado automaticamente • Ano {activePeriodYear}
          </p>

          {revivalNightData.count === 0 ? (
            <div className={`${cardCls} mt-5 px-6 py-10 text-center`}>
              <p className="text-lg font-bold">Nenhuma Revival Night em {activePeriodYear} ainda</p>
              <p className="mt-1 text-xs text-white/85">
                Assim que o primeiro culto de um mês for lançado em Dados de Cultos, ele entra aqui automaticamente.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className={`${cardCls} col-span-2 flex flex-col items-center justify-center px-4 py-10 text-center lg:col-span-1 lg:row-span-2`}>
                <p className="text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">
                  {revivalNightData.stats.participacoes.toLocaleString('pt-BR')}
                </p>
                <p className="mt-2 text-sm font-semibold">participações com avivalistas</p>
              </div>
              <div className={`${cardCls} flex flex-col items-center justify-center px-3 py-6 text-center`}>
                <p className="text-4xl font-bold tabular-nums sm:text-5xl">{revivalNightData.stats.reconciliacoes}</p>
                <p className="mt-1.5 text-xs font-semibold">reencontros</p>
              </div>
              <div className={`${cardCls} flex flex-col items-center justify-center px-3 py-6 text-center`}>
                <p className="text-4xl font-bold tabular-nums sm:text-5xl">{revivalNightData.count}</p>
                <p className="mt-1.5 text-xs font-semibold">
                  {revivalNightData.count === 1 ? 'noite de avivamento' : 'noites de avivamento'}
                </p>
              </div>
              <div className={`${cardCls} flex flex-col items-center justify-center px-3 py-6 text-center`}>
                <p className="flex items-center gap-2 text-4xl font-bold tabular-nums sm:text-5xl">
                  <span>{revivalNightData.stats.decisoes}</span>
                  <span className="h-10 w-[3px] rounded bg-white" />
                  <span>{revivalNightData.stats.batismos}</span>
                </p>
                <p className="mt-1.5 text-xs font-semibold leading-snug">
                  {revivalNightData.stats.decisoes} {revivalNightData.stats.decisoes === 1 ? 'decisão' : 'decisões'} por Jesus e{' '}
                  {revivalNightData.stats.batismos} {revivalNightData.stats.batismos === 1 ? 'batismo' : 'batismos'} em águas
                </p>
              </div>
              <div className={`${cardCls} flex flex-col items-center justify-center px-3 py-6 text-center`}>
                <p className="text-4xl font-bold tabular-nums sm:text-5xl">{revivalNightData.stats.visitantes}</p>
                <p className="mt-1.5 text-xs font-semibold">visitantes</p>
              </div>
            </div>
          )}
        </section>

        {/* ============ iGRUPOS (grupos atuais por cidade) ============ */}
        {igroupCities && igroupCities.length > 0 && (
          <section className="border-t border-white/15 px-6 py-10 sm:px-12">
            <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">iGrupos</h3>
            <p className="text-xs text-white/85">Quantidade atual de iGrupos em cada cidade</p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className={`${cardCls} flex flex-col items-center justify-center px-3 py-6 text-center bg-white/10`}>
                <p className="text-4xl font-bold tabular-nums sm:text-5xl">
                  {igroupTotal}
                </p>
                <p className="mt-1.5 text-xs font-semibold">iGrupos no total</p>
              </div>
              {igroupCities.map((c) => (
                <div key={c.city} className={`${cardCls} flex flex-col items-center justify-center px-3 py-6 text-center`}>
                  <p className="text-4xl font-bold tabular-nums sm:text-5xl">{c.count}</p>
                  <p className="mt-1.5 text-xs font-semibold">
                    {c.count === 1 ? 'iGrupo' : 'iGrupos'} em {c.city}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ============ ORGANOGRAMA OUTSIDE (da aba Estrutura da Liderança) ============ */}
        {orgChart && (
          <>
            <section className="border-t border-white/15 px-6 py-10 sm:px-12">
              <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">Organograma Outside</h3>
              <p className="text-xs text-white/85">Pastores e Conselho</p>

              {orgChart.pastors.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {orgChart.pastors.map((p) => (
                    <div key={p.name} className={`${cardCls} px-4 py-3.5 text-center`}>
                      <p className="text-lg font-bold">{p.name}</p>
                      {p.title && <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/90">{p.title}</p>}
                    </div>
                  ))}
                </div>
              )}

              {orgChart.council.length > 0 && (
                <>
                  <p className="mt-6 text-xs font-bold uppercase tracking-[0.25em]">Conselho</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {orgChart.council.map((name) => (
                      <div key={name} className={`${cardCls} px-3 py-1.5 text-center text-xs font-bold`}>
                        {name}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {orgChart.ministries.length > 0 && (
              <section className="border-t border-white/15 px-6 py-10 sm:px-12">
                <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">Organograma Outside</h3>
                <p className="text-xs text-white/85">Lideranças</p>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {orgChart.ministries.map((m) => (
                    <div key={m.name} className={`${cardCls} flex flex-col`}>
                      <p className="border-b-[1.5px] border-white/90 px-3 py-2 text-center text-xs font-bold uppercase tracking-wide">
                        {m.name}
                      </p>
                      <div className="flex-1 space-y-0.5 px-3 py-2.5 text-xs font-semibold">
                        {m.leaders.length > 0 ? (
                          m.leaders.map((l) => <p key={l}>{l}</p>)
                        ) : (
                          <p className="italic font-normal text-white/70">Sem líderes cadastrados</p>
                        )}
                      </div>
                      {m.heads && <p className="px-3 pb-2 text-center text-[10px] text-white/90">HEADS: {m.heads}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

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
                    {editingHighlight ? 'Editar Evento do Mês' : 'Adicionar Evento do Mês'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Aparece só como um aviso no mês (ex: “Agosto: teve Copa do Mundo”)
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
                    O que teve neste mês? *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Copa do Mundo, Conferência Wave..."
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
