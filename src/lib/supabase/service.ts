import { supabase } from './client';
import { 
  Service, 
  Ministry, 
  Volunteer, 
  ServiceVisitor, 
  Schedule,
  DashboardMetrics,
  MonthlyMetricItem,
  ServiceStatus
} from '@/types/hangout';
import { extractVisitorRegionMeta, mergeVisitorRegionInterests } from '@/lib/visitorRegion';
import {
  getCapturedContactCountsForDate,
  syncServiceMetricsFromContacts,
} from '@/lib/contactServiceSync';

// 9 Ministérios Oficiais do Hangout
export const OFFICIAL_MINISTRIES: { name: string; description: string; color: string }[] = [
  { name: 'Hangout', description: 'Recepção, acolhimento, conexão de visitantes e cultura Outside', color: '#2563EB' },
  { name: 'Staff', description: 'Organização de fluxo, suporte operacional e segurança do ambiente', color: '#1D4ED8' },
  { name: 'Projeção', description: 'Operação de letras, telas, vídeos e suporte visual do culto', color: '#4338CA' },
  { name: 'Stories', description: 'Cobertura em tempo real para mídias sociais e engajamento', color: '#7C3AED' },
  { name: 'Fotos', description: 'Registro fotográfico profissional dos cultos e das vidas', color: '#6D28D9' },
  { name: 'Infra', description: 'Estrutura física, climatização, limpeza, montagem e equipamentos', color: '#0F766E' },
  { name: 'Gestão', description: 'Administração de dados, escalas, métricas e suporte à liderança', color: '#0369A1' },
  { name: 'Profético', description: 'Intercessão, escuta espiritual, oração e acolhimento profético', color: '#B45309' },
  { name: 'Músicos', description: 'Banda, arranjos, instrumentos e excelência no louvor', color: '#BE185D' },
];

export const PERIOD_MONTHS = [
  { key: '2026-01', label: 'Janeiro de 2026' },
  { key: '2026-02', label: 'Fevereiro de 2026' },
  { key: '2026-03', label: 'Março de 2026' },
  { key: '2026-04', label: 'Abril de 2026' },
  { key: '2026-05', label: 'Maio de 2026' },
  { key: '2026-06', label: 'Junho de 2026' },
  { key: '2026-07', label: 'Julho de 2026' },
  { key: '2026-08', label: 'Agosto de 2026' },
  { key: '2026-09', label: 'Setembro de 2026' },
  { key: '2026-10', label: 'Outubro de 2026' },
  { key: '2026-11', label: 'Novembro de 2026' },
  { key: '2026-12', label: 'Dezembro de 2026' },
  { key: '2027-01', label: 'Janeiro de 2027' },
  { key: '2027-02', label: 'Fevereiro de 2027' },
  { key: '2027-03', label: 'Março de 2027' },
  { key: '2027-04', label: 'Abril de 2027' },
  { key: '2027-05', label: 'Maio de 2027' },
  { key: '2027-06', label: 'Junho de 2027' },
  { key: '2027-07', label: 'Julho de 2027' },
  { key: '2027-08', label: 'Agosto de 2027' },
  { key: '2027-09', label: 'Setembro de 2027' },
  { key: '2027-10', label: 'Outubro de 2027' },
  { key: '2027-11', label: 'Novembro de 2027' },
  { key: '2027-12', label: 'Dezembro de 2027' },
];

// ==========================================
// 1. MÉTRICAS E INDICADORES DO DASHBOARD
// ==========================================
export async function fetchDashboardMetrics(monthFilter?: string): Promise<DashboardMetrics> {
  try {
    let query = supabase
      .from('services')
      .select('*')
      .order('service_date', { ascending: true });

    const { data: services, error: servError } = await query;
    if (servError) throw servError;

    const allServices: Service[] = (services || []).map((s: any) => ({
      ...s,
      members_attendance: s.members_attendance ?? (s.total_attendance ? Math.max(0, s.total_attendance - (s.total_visitors || 0)) : 0),
      volunteers_served_count: s.volunteers_served_count ?? 0
    }));

    // Buscar visitantes
    const { data: visitorsData } = await supabase
      .from('service_visitors')
      .select('id, visit_date, is_archived');

    const allVisitors = visitorsData || [];

    // Mapeamento Mensal Estruturado
    const monthMap: Record<string, MonthlyMetricItem> = {};

    // Inicializa todos os períodos padrão para garantir que existam
    PERIOD_MONTHS.forEach(p => {
      monthMap[p.key] = {
        month: p.label,
        monthKey: p.key,
        attendance: 0,
        members: 0,
        visitors: 0,
        decisions_jesus: 0,
        baptisms: 0,
        reconciliations: 0,
        volunteers_served: 0
      };
    });

    // Popula com dados reais de cultos
    allServices.forEach(s => {
      const monthKey = s.service_date.slice(0, 7);
      if (!monthMap[monthKey]) {
        const [y, m] = monthKey.split('-');
        const dateObj = new Date(parseInt(y), parseInt(m) - 1, 1);
        const monthLabel = dateObj.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        monthMap[monthKey] = {
          month: monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1),
          monthKey,
          attendance: 0,
          members: 0,
          visitors: 0,
          decisions_jesus: 0,
          baptisms: 0,
          reconciliations: 0,
          volunteers_served: 0
        };
      }

      const item = monthMap[monthKey];
      item.members += (s.members_attendance || 0);
      item.visitors += (s.total_visitors || 0);
      item.attendance += ((s.members_attendance || 0) + (s.total_visitors || 0));
      item.decisions_jesus += (s.decisions_jesus || 0);
      item.baptisms += (s.baptism_decisions || 0);
      item.reconciliations += (s.reconciliations || 0);
      item.volunteers_served += (s.volunteers_served_count || 0);
    });

    // Se houver visitantes registrados na ficha de visitantes, soma nas métricas de novos visitantes por data
    allVisitors.forEach(v => {
      if (v.visit_date) {
        const monthKey = v.visit_date.slice(0, 7);
        if (monthMap[monthKey]) {
          // Mantém contagem sincronizada
        }
      }
    });

    // Filtrar conforme mês selecionado se houver
    let scopedServices = allServices;
    if (monthFilter && monthFilter !== 'all') {
      scopedServices = allServices.filter(s => s.service_date.startsWith(monthFilter));
    }

    const totalServicesCount = scopedServices.length;
    const totalMembersAttendance = scopedServices.reduce((acc, s) => acc + (s.members_attendance || 0), 0);
    const totalVisitors = scopedServices.reduce((acc, s) => acc + (s.total_visitors || 0), 0);
    const totalDecisionsJesus = scopedServices.reduce((acc, s) => acc + (s.decisions_jesus || 0), 0);
    const totalReconciliations = scopedServices.reduce((acc, s) => acc + (s.reconciliations || 0), 0);
    const totalBaptismDecisions = scopedServices.reduce((acc, s) => acc + (s.baptism_decisions || 0), 0);
    const totalVolunteerParticipations = scopedServices.reduce((acc, s) => acc + (s.volunteers_served_count || 0), 0);
    const totalAttendance = totalMembersAttendance + totalVisitors;

    // Contagem de novas pessoas cadastradas na ficha de visitantes no período
    let scopedVisitorsCount = 0;
    if (monthFilter && monthFilter !== 'all') {
      scopedVisitorsCount = allVisitors.filter(v => v.visit_date && v.visit_date.startsWith(monthFilter)).length;
    } else {
      scopedVisitorsCount = allVisitors.length;
    }
    const totalNewPeople = scopedVisitorsCount > 0 ? scopedVisitorsCount : totalVisitors;

    // Cálculo do Crescimento Mensal (compara com o mês imediatamente anterior)
    let monthlyGrowthPct = 0;
    if (monthFilter && monthFilter !== 'all') {
      const currentIndex = PERIOD_MONTHS.findIndex(p => p.key === monthFilter);
      if (currentIndex > 0) {
        const prevKey = PERIOD_MONTHS[currentIndex - 1].key;
        const currentTotal = (monthMap[monthFilter]?.visitors || 0) + (monthMap[monthFilter]?.members || 0);
        const prevTotal = (monthMap[prevKey]?.visitors || 0) + (monthMap[prevKey]?.members || 0);
        if (prevTotal > 0) {
          monthlyGrowthPct = parseFloat((((currentTotal - prevTotal) / prevTotal) * 100).toFixed(1));
        } else if (currentTotal > 0) {
          monthlyGrowthPct = 100.0;
        }
      }
    }

    const monthlyData = Object.values(monthMap);

    return {
      totalNewPeople,
      totalVisitors,
      totalDecisionsJesus,
      totalReconciliations,
      totalBaptismDecisions,
      totalServicesCount,
      totalAttendance,
      totalMembersAttendance,
      distinctVolunteersServed: totalVolunteerParticipations,
      totalVolunteerParticipations,
      monthlyGrowth: {
        visitorsGrowthPct: monthlyGrowthPct,
        attendanceGrowthPct: monthlyGrowthPct,
        decisionsGrowthPct: monthlyGrowthPct,
        volunteersGrowthPct: monthlyGrowthPct
      },
      monthlyData
    };
  } catch (err) {
    console.error('Erro ao buscar métricas:', err);
    return {
      totalNewPeople: 0,
      totalVisitors: 0,
      totalDecisionsJesus: 0,
      totalReconciliations: 0,
      totalBaptismDecisions: 0,
      totalServicesCount: 0,
      totalAttendance: 0,
      totalMembersAttendance: 0,
      distinctVolunteersServed: 0,
      totalVolunteerParticipations: 0,
      monthlyGrowth: { visitorsGrowthPct: 0, attendanceGrowthPct: 0, decisionsGrowthPct: 0, volunteersGrowthPct: 0 },
      monthlyData: []
    };
  }
}

// ==========================================
// 2. DADOS DE CULTOS (SERVICES)
// ==========================================
export async function fetchServices(): Promise<Service[]> {
  const { data, error } = await supabase
    .from('services')
    .select('*')
    .order('service_date', { ascending: false });

  if (error) {
    console.error('Erro ao buscar cultos:', error);
    return [];
  }

  return (data || []).map((s: any) => ({
    ...s,
    members_attendance: s.members_attendance ?? (s.total_attendance ? Math.max(0, s.total_attendance - (s.total_visitors || 0)) : 0),
    volunteers_served_count: s.volunteers_served_count ?? 0,
    volunteers_served_ids: s.volunteers_served_ids || []
  })) as Service[];
}

function sanitizeServicePayload(service: Partial<Service>): Record<string, any> {
  const payload: Record<string, any> = {};
  if (service.service_date !== undefined) payload.service_date = service.service_date;
  if (service.service_name !== undefined) payload.service_name = service.service_name;
  if (service.service_time !== undefined) payload.service_time = service.service_time;
  if (service.preacher_name !== undefined) payload.preacher_name = service.preacher_name?.trim() || null;
  if (service.serving_team !== undefined) payload.serving_team = service.serving_team || null;
  if (service.members_attendance !== undefined) payload.members_attendance = Number(service.members_attendance) || 0;
  if (service.total_visitors !== undefined) payload.total_visitors = Number(service.total_visitors) || 0;
  if (service.decisions_jesus !== undefined) payload.decisions_jesus = Number(service.decisions_jesus) || 0;
  if (service.reconciliations !== undefined) payload.reconciliations = Number(service.reconciliations) || 0;
  if (service.baptism_decisions !== undefined) payload.baptism_decisions = Number(service.baptism_decisions) || 0;
  if (service.volunteers_served_count !== undefined) payload.volunteers_served_count = Number(service.volunteers_served_count) || 0;
  if (service.volunteers_served_ids !== undefined) payload.volunteers_served_ids = service.volunteers_served_ids || [];
  if (service.ministry_breakdown !== undefined) payload.ministry_breakdown = service.ministry_breakdown || {};
  if (service.notes !== undefined) payload.notes = service.notes?.trim() || null;
  if (service.status !== undefined) payload.status = service.status;
  if (service.submitted_by !== undefined) payload.submitted_by = service.submitted_by || null;
  if (service.submitted_at !== undefined) payload.submitted_at = service.submitted_at || null;
  if (service.reviewed_by !== undefined) payload.reviewed_by = service.reviewed_by || null;
  if (service.reviewed_at !== undefined) payload.reviewed_at = service.reviewed_at || null;
  if (service.return_reason !== undefined) payload.return_reason = service.return_reason || null;
  return payload;
}

export async function createService(service: Omit<Service, 'id' | 'created_at'>): Promise<Service | null> {
  const payload = sanitizeServicePayload(service);
  payload.total_attendance = (Number(service.members_attendance) || 0) + (Number(service.total_visitors) || 0);
  payload.volunteers_served_ids = service.volunteers_served_ids || [];

  const { data, error } = await supabase
    .from('services')
    .insert([payload])
    .select()
    .single();

  if (error) {
    console.error('Erro ao registrar culto:', error);
    throw error;
  }
  return data as Service;
}

export async function updateService(id: string, updates: Partial<Service>): Promise<Service | null> {
  const payload = sanitizeServicePayload(updates);
  payload.updated_at = new Date().toISOString();

  if (updates.members_attendance !== undefined || updates.total_visitors !== undefined) {
    const members = Number(updates.members_attendance ?? 0) || 0;
    const visitors = Number(updates.total_visitors ?? 0) || 0;
    payload.total_attendance = members + visitors;
  }

  const { data, error } = await supabase
    .from('services')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Erro ao atualizar culto:', error);
    throw error;
  }
  return data as Service;
}

export async function deleteService(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('services')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao excluir culto:', error);
    throw error;
  }
  return true;
}

export async function updateServiceStatus(
  id: string, 
  status: ServiceStatus, 
  reviewedBy?: string, 
  returnReason?: string
): Promise<boolean> {
  const payload: any = {
    status,
    updated_at: new Date().toISOString()
  };

  if (status === 'approved' || status === 'returned') {
    payload.reviewed_by = reviewedBy;
    payload.reviewed_at = new Date().toISOString();
  }

  if (status === 'returned') {
    payload.return_reason = returnReason;
  }

  const { error } = await supabase
    .from('services')
    .update(payload)
    .eq('id', id);

  if (error) throw error;
  return true;
}

function computeTotalVolunteersFromBreakdown(
  breakdown: Record<string, { count: number; names?: string }> | null | undefined,
  preacherName?: string | null
): number {
  const breakdownSum = Object.entries(breakdown || {}).reduce((acc, [key, entry]) => {
    if (key === 'Ministração') return acc;
    return acc + (Number(entry?.count) || 0);
  }, 0);
  const preacherExtra = preacherName && preacherName.trim() ? 1 : 0;
  return breakdownSum + preacherExtra;
}

async function findTargetServiceRow(params: {
  serviceId?: string;
  serviceDate: string;
  servingTeam?: string;
}): Promise<any | null> {
  if (params.serviceId) {
    const { data } = await supabase
      .from('services')
      .select('*')
      .eq('id', params.serviceId)
      .maybeSingle();
    if (data) return data;
  }

  const { data: onDate } = await supabase
    .from('services')
    .select('*')
    .eq('service_date', params.serviceDate)
    .order('created_at', { ascending: false });

  if (!onDate || onDate.length === 0) return null;
  if (params.servingTeam) {
    const exactTeam = onDate.find((s: any) => s.serving_team === params.servingTeam);
    if (exactTeam) return exactTeam;
  }
  return onDate[0];
}

export async function saveMembersAttendanceOnly(params: {
  serviceId?: string;
  serviceDate: string;
  servingTeam: string;
  membersCount: number;
}): Promise<Service | null> {
  const membersCount = Math.max(0, Math.floor(Number(params.membersCount) || 0));
  const existing = await findTargetServiceRow(params);

  if (existing) {
    const visitors = Number(existing.total_visitors) || 0;
    const { data, error } = await supabase
      .from('services')
      .update({
        members_attendance: membersCount,
        total_attendance: membersCount + visitors,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) throw error;
    return data as Service;
  }

  const captured = await getCapturedContactCountsForDate(supabase, params.serviceDate);
  const { data, error } = await supabase
    .from('services')
    .insert([
      {
        service_date: params.serviceDate,
        service_name: `Culto • ${params.servingTeam || 'Time 1'}`,
        service_time: '19:30',
        serving_team: params.servingTeam || 'Time 1',
        members_attendance: membersCount,
        total_visitors: captured.visitors,
        decisions_jesus: captured.decisions_jesus,
        baptism_decisions: captured.baptism_decisions,
        reconciliations: captured.reconciliations,
        total_attendance: membersCount + captured.visitors,
        volunteers_served_count: 0,
        volunteers_served_ids: [],
        ministry_breakdown: {},
        status: 'approved',
      },
    ])
    .select()
    .single();

  if (error) throw error;
  return data as Service;
}

/** Salva só o nome de quem está ministrando no culto da data (cria o culto se ainda não existir) */
export async function saveServicePreacherOnly(params: {
  serviceId?: string;
  serviceDate: string;
  servingTeam: string;
  preacherName: string;
}): Promise<Service | null> {
  const preacher = params.preacherName.trim() || null;
  const existing = await findTargetServiceRow(params);

  if (existing) {
    const { data, error } = await supabase
      .from('services')
      .update({ preacher_name: preacher, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) throw error;
    return data as Service;
  }

  const captured = await getCapturedContactCountsForDate(supabase, params.serviceDate);
  const { data, error } = await supabase
    .from('services')
    .insert([
      {
        service_date: params.serviceDate,
        service_name: `Culto • ${params.servingTeam || 'Time 1'}`,
        service_time: '19:30',
        serving_team: params.servingTeam || 'Time 1',
        preacher_name: preacher,
        members_attendance: 0,
        total_visitors: captured.visitors,
        decisions_jesus: captured.decisions_jesus,
        baptism_decisions: captured.baptism_decisions,
        reconciliations: captured.reconciliations,
        total_attendance: captured.visitors,
        volunteers_served_count: 0,
        volunteers_served_ids: [],
        ministry_breakdown: {},
        status: 'approved',
      },
    ])
    .select()
    .single();
  if (error) throw error;
  return data as Service;
}

export async function saveSingleMinistryCount(params: {
  serviceId?: string;
  serviceDate: string;
  servingTeam: string;
  ministryName: string;
  count: number;
}): Promise<Service | null> {
  const cleanCount = Math.max(0, Math.floor(Number(params.count) || 0));
  const existing = await findTargetServiceRow(params);

  if (existing) {
    const nextBreakdown = {
      ...(existing.ministry_breakdown || {}),
      [params.ministryName]: { count: cleanCount, names: '' },
    };
    const totalVolunteers = computeTotalVolunteersFromBreakdown(nextBreakdown, existing.preacher_name);

    const { data, error } = await supabase
      .from('services')
      .update({
        ministry_breakdown: nextBreakdown,
        volunteers_served_count: totalVolunteers,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) throw error;
    return data as Service;
  }

  const captured = await getCapturedContactCountsForDate(supabase, params.serviceDate);
  const nextBreakdown = {
    [params.ministryName]: { count: cleanCount, names: '' },
  };
  const { data, error } = await supabase
    .from('services')
    .insert([
      {
        service_date: params.serviceDate,
        service_name: `Culto • ${params.servingTeam || 'Time 1'}`,
        service_time: '19:30',
        serving_team: params.servingTeam || 'Time 1',
        members_attendance: 0,
        total_visitors: captured.visitors,
        decisions_jesus: captured.decisions_jesus,
        baptism_decisions: captured.baptism_decisions,
        reconciliations: captured.reconciliations,
        total_attendance: captured.visitors,
        volunteers_served_count: cleanCount,
        volunteers_served_ids: [],
        ministry_breakdown: nextBreakdown,
        status: 'approved',
      },
    ])
    .select()
    .single();

  if (error) throw error;
  return data as Service;
}

export async function saveRemainingServiceData(params: {
  serviceId?: string;
  serviceDate: string;
  servingTeam: string;
  preacherName?: string;
  totalVisitors: number;
  decisionsJesus: number;
  baptismDecisions: number;
  reconciliations: number;
  notes?: string;
}): Promise<Service | null> {
  const existing = await findTargetServiceRow(params);
  const visitors = Math.max(0, Math.floor(Number(params.totalVisitors) || 0));
  const decisions = Math.max(0, Math.floor(Number(params.decisionsJesus) || 0));
  const baptisms = Math.max(0, Math.floor(Number(params.baptismDecisions) || 0));
  const reconciliations = Math.max(0, Math.floor(Number(params.reconciliations) || 0));
  const cleanPreacher = params.preacherName?.trim() || null;
  const cleanNotes = params.notes?.trim() || null;

  if (existing) {
    const members = Number(existing.members_attendance) || 0;
    const totalVolunteers = computeTotalVolunteersFromBreakdown(existing.ministry_breakdown, cleanPreacher);
    const { data, error } = await supabase
      .from('services')
      .update({
        preacher_name: cleanPreacher,
        total_visitors: visitors,
        decisions_jesus: decisions,
        baptism_decisions: baptisms,
        reconciliations,
        notes: cleanNotes,
        total_attendance: members + visitors,
        volunteers_served_count: totalVolunteers,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) throw error;
    return data as Service;
  }

  const { data, error } = await supabase
    .from('services')
    .insert([
      {
        service_date: params.serviceDate,
        service_name: `Culto • ${params.servingTeam || 'Time 1'}`,
        service_time: '19:30',
        serving_team: params.servingTeam || 'Time 1',
        preacher_name: cleanPreacher,
        members_attendance: 0,
        total_visitors: visitors,
        decisions_jesus: decisions,
        baptism_decisions: baptisms,
        reconciliations,
        notes: cleanNotes,
        total_attendance: visitors,
        volunteers_served_count: cleanPreacher ? 1 : 0,
        volunteers_served_ids: [],
        ministry_breakdown: {},
        status: 'approved',
      },
    ])
    .select()
    .single();

  if (error) throw error;
  return data as Service;
}

// ==========================================
// 3. MINISTÉRIOS (9 OFICIAIS)
// ==========================================
export async function fetchMinistries(): Promise<Ministry[]> {
  const { data, error } = await supabase
    .from('ministries')
    .select('*')
    .neq('name', 'Ministração')
    .order('name');

  if (error || !data || data.length === 0) {
    return OFFICIAL_MINISTRIES.map((m, idx) => ({
      id: `min-${idx + 1}`,
      name: m.name,
      description: m.description,
      is_active: true,
      color_hex: m.color,
      created_at: new Date().toISOString()
    }));
  }

  return data as Ministry[];
}

export async function createMinistry(name: string, description?: string, color_hex = '#2563EB'): Promise<Ministry | null> {
  const { data, error } = await supabase
    .from('ministries')
    .insert([{
      name: name.trim(),
      description: description?.trim() || '',
      color_hex,
      is_active: true
    }])
    .select()
    .single();

  if (error) {
    console.error('Erro ao criar ministério:', error);
    throw error;
  }
  return data as Ministry;
}

// ==========================================
// 4. VOLUNTÁRIOS
// ==========================================
export async function fetchVolunteers(): Promise<Volunteer[]> {
  const { normalizePersonName, parseMinistryList } = await import('@/lib/ministryUtils');
  const { data, error } = await supabase
    .from('volunteers')
    .select(`
      *,
      volunteer_ministries (
        ministry:ministries (name)
      )
    `)
    .order('full_name');

  const hydrate = (v: any): Volunteer => {
    const relMinistries =
      v.volunteer_ministries?.map((vm: any) => vm.ministry?.name).filter(Boolean) || [];
    const merged = parseMinistryList([
      ...(Array.isArray(v.ministries) ? v.ministries : []),
      ...(v.ministry ? [v.ministry] : []),
      ...relMinistries,
    ]);
    const finalMinistries = merged.length > 0 ? merged : ['Hangout'];
    return {
      ...v,
      ministry: finalMinistries[0],
      ministries: finalMinistries,
    };
  };

  if (error) {
    const { data: raw } = await supabase.from('volunteers').select('*').order('full_name');
    return (raw || []).map(hydrate);
  }

  // Deduplica visualmente caso existam registros legados idênticos? Não exclui dados existentes; preserva todos ordenados
  void normalizePersonName;
  return (data || []).map(hydrate);
}

export async function createVolunteer(
  volunteer: Omit<Volunteer, 'id' | 'created_at' | 'ministries'> & { ministries?: string[] }, 
  ministryIds?: string[]
): Promise<Volunteer | null> {
  const { normalizePersonName, parseMinistryList } = await import('@/lib/ministryUtils');
  const cleanName = volunteer.full_name.trim();
  const normalizedTarget = normalizePersonName(cleanName);

  // Evitar cadastros duplicados da mesma pessoa
  const { data: existingRows } = await supabase
    .from('volunteers')
    .select('id, full_name');

  const duplicate = (existingRows || []).find(
    (row: any) => normalizePersonName(row.full_name) === normalizedTarget
  );
  if (duplicate) {
    throw new Error(
      `Já existe um voluntário cadastrado com o nome "${duplicate.full_name}". Edite o cadastro existente para vincular mais ministérios.`
    );
  }

  const chosenList = parseMinistryList([
    ...(Array.isArray(volunteer.ministries) ? volunteer.ministries : []),
    ...(volunteer.ministry ? [volunteer.ministry] : []),
  ]);
  const finalMinistries = chosenList.length > 0 ? chosenList : ['Hangout'];

  const payload: Record<string, any> = {
    full_name: cleanName,
    phone: volunteer.phone?.trim() || null,
    email: volunteer.email?.trim() || null,
    team: null,
    ministry: finalMinistries[0],
    ministries: finalMinistries,
    status: volunteer.status || 'active',
    notes: volunteer.notes || null
  };

  const { data, error } = await supabase
    .from('volunteers')
    .insert([payload])
    .select()
    .single();

  if (error) {
    console.error('Erro ao cadastrar voluntário:', error);
    throw error;
  }

  if (ministryIds && ministryIds.length > 0 && data) {
    const records = ministryIds.map(mId => ({
      volunteer_id: data.id,
      ministry_id: mId
    }));
    await supabase.from('volunteer_ministries').insert(records);
  }

  return {
    ...data,
    ministry: finalMinistries[0],
    ministries: finalMinistries,
  } as Volunteer;
}

export async function updateVolunteer(id: string, updates: Partial<Volunteer>): Promise<Volunteer | null> {
  const { normalizePersonName, parseMinistryList } = await import('@/lib/ministryUtils');
  const payload: Record<string, any> = {
    updated_at: new Date().toISOString()
  };

  if (updates.full_name !== undefined) {
    const cleanName = updates.full_name.trim();
    const normalizedTarget = normalizePersonName(cleanName);

    const { data: existingRows } = await supabase
      .from('volunteers')
      .select('id, full_name');

    const duplicate = (existingRows || []).find(
      (row: any) => row.id !== id && normalizePersonName(row.full_name) === normalizedTarget
    );
    if (duplicate) {
      throw new Error(
        `Já existe outro voluntário cadastrado com o nome "${duplicate.full_name}".`
      );
    }

    payload.full_name = cleanName;
  }
  if ('phone' in updates) payload.phone = updates.phone?.trim() || null;
  if ('email' in updates) payload.email = updates.email?.trim() || null;

  if ('ministries' in updates || 'ministry' in updates) {
    const mergedList = parseMinistryList([
      ...(Array.isArray(updates.ministries) ? updates.ministries : []),
      ...(updates.ministry ? [updates.ministry] : []),
    ]);
    const finalMinistries = mergedList.length > 0 ? mergedList : ['Hangout'];
    payload.ministry = finalMinistries[0];
    payload.ministries = finalMinistries;
  }
  if ('status' in updates) payload.status = updates.status || 'active';
  if ('notes' in updates) payload.notes = updates.notes?.trim() || null;
  if ('team' in updates) payload.team = null;

  const { data, error } = await supabase
    .from('volunteers')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Erro ao atualizar voluntário:', error);
    throw error;
  }

  if ('ministries' in updates || 'ministry' in updates) {
    await supabase.from('volunteer_ministries').delete().eq('volunteer_id', id);
  }

  return {
    ...data,
    ministry: data.ministry || (Array.isArray(data.ministries) ? data.ministries[0] : 'Hangout'),
    ministries: parseMinistryList(data.ministries || data.ministry || ['Hangout']),
  } as Volunteer;
}

export async function deleteVolunteer(id: string): Promise<boolean> {
  // Remove relações se houver
  await supabase.from('volunteer_ministries').delete().eq('volunteer_id', id);
  const { error } = await supabase
    .from('volunteers')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao excluir voluntário:', error);
    throw error;
  }
  return true;
}

// ==========================================
// 5. ABA DE CAPTAÇÃO DE CONTATOS (EX-VISITANTES)
// ==========================================
export async function fetchVisitors(includeArchived = false): Promise<ServiceVisitor[]> {
  let query = supabase
    .from('service_visitors')
    .select('*')
    .order('created_at', { ascending: false });

  if (!includeArchived) {
    // Busca ativos por padrão
    query = query.or('is_archived.is.null,is_archived.eq.false');
  }

  const { data, error } = await query;
  if (error) {
    console.error('Erro ao buscar contatos:', error);
    return [];
  }

  return (data || []).map((v: any) => {
    const meta = extractVisitorRegionMeta(v);
    return {
      ...v,
      city: meta.city,
      contact_type: meta.contact_type,
      contact_types: meta.contact_types,
      igrupo_contacted: meta.igrupo_contacted,
      igrupo_contacted_at: meta.igrupo_contacted_at,
      igrupo_contacted_by: meta.igrupo_contacted_by,
      igrupo_contacted_group_id: meta.igrupo_contacted_group_id,
      contacted_by_integration: Boolean(v.contacted_by_integration) || meta.igrupo_contacted,
      participated_igrupo: Boolean(v.participated_igrupo),
      participated_outblend: Boolean(v.participated_outblend),
      is_archived: Boolean(v.is_archived)
    };
  }) as ServiceVisitor[];
}

export async function createVisitor(visitor: Omit<ServiceVisitor, 'id' | 'created_at'>): Promise<ServiceVisitor | null> {
  const interests = mergeVisitorRegionInterests(visitor.interests, {
    city: visitor.city || null,
    contact_type: visitor.contact_type || 'visitante',
    contact_types: visitor.contact_types,
    igrupo_contacted: visitor.igrupo_contacted,
    igrupo_contacted_at: visitor.igrupo_contacted_at,
    igrupo_contacted_by: visitor.igrupo_contacted_by,
    igrupo_contacted_group_id: visitor.igrupo_contacted_group_id,
  });

  const payload: Record<string, any> = {
    full_name: visitor.full_name.trim(),
    phone: visitor.phone?.trim() || null,
    age: visitor.age ? Number(visitor.age) : null,
    neighborhood: visitor.neighborhood?.trim() || null,
    interests: interests.length > 0 ? interests : null,
    visit_date: visitor.visit_date || new Date().toISOString().split('T')[0],
    contact_volunteer_name: visitor.contact_volunteer_name?.trim() || null,
    notes: visitor.notes?.trim() || null,
    accompanied: Boolean(visitor.accompanied),
    service_id: visitor.service_id || null,
    is_archived: false
  };

  const { data, error } = await supabase
    .from('service_visitors')
    .insert([payload])
    .select()
    .single();

  if (error) {
    console.error('Erro ao cadastrar contato:', error);
    throw error;
  }
  const meta = extractVisitorRegionMeta(data);

  // Contabiliza automaticamente no culto correspondente àquela data
  try {
    await syncServiceMetricsFromContacts(supabase, data.visit_date, data.service_id);
  } catch (syncCountErr) {
    console.warn('Aviso ao atualizar contagem automática do culto:', syncCountErr);
  }

  // Envia o contato recém-cadastrado direto para a aba da Integração (sem marcação)
  if (typeof window !== 'undefined') {
    try {
      await fetch('/api/integration/sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: data.id,
          name: data.full_name,
          phone: data.phone || '',
          city: meta.city || '',
          neighborhood: data.neighborhood || '',
          visitDate: data.visit_date,
          status: 'pendente',
        }),
      });
    } catch (syncErr) {
      console.warn('Aviso ao sincronizar contato com Integração:', syncErr);
    }
  }

  return { ...data, ...meta } as ServiceVisitor;
}

export async function updateVisitor(id: string, updates: Partial<ServiceVisitor>): Promise<ServiceVisitor | null> {
  const { data: currentRow } = await supabase
    .from('service_visitors')
    .select('interests, visit_date, service_id')
    .eq('id', id)
    .maybeSingle();

  const payload: Record<string, any> = {};
  if (updates.full_name !== undefined) payload.full_name = updates.full_name.trim();
  if ('phone' in updates) payload.phone = updates.phone?.trim() || null;
  if ('age' in updates) payload.age = updates.age ? Number(updates.age) : null;
  if ('neighborhood' in updates) payload.neighborhood = updates.neighborhood?.trim() || null;
  if ('visit_date' in updates) payload.visit_date = updates.visit_date || null;
  if ('contact_volunteer_name' in updates) payload.contact_volunteer_name = updates.contact_volunteer_name?.trim() || null;
  if ('notes' in updates) payload.notes = updates.notes?.trim() || null;
  if ('accompanied' in updates) payload.accompanied = Boolean(updates.accompanied);
  if ('service_id' in updates) payload.service_id = updates.service_id || null;
  if ('is_archived' in updates) payload.is_archived = Boolean(updates.is_archived);

  if (
    'city' in updates ||
    'contact_type' in updates ||
    'contact_types' in updates ||
    'igrupo_contacted' in updates ||
    'igrupo_contacted_at' in updates ||
    'igrupo_contacted_by' in updates ||
    'igrupo_contacted_group_id' in updates ||
    'interests' in updates
  ) {
    payload.interests = mergeVisitorRegionInterests(updates.interests ?? currentRow?.interests, {
      city: 'city' in updates ? updates.city || null : undefined,
      contact_type: 'contact_type' in updates ? updates.contact_type : undefined,
      contact_types: 'contact_types' in updates ? updates.contact_types : undefined,
      igrupo_contacted: updates.igrupo_contacted,
      igrupo_contacted_at: updates.igrupo_contacted_at,
      igrupo_contacted_by: updates.igrupo_contacted_by,
      igrupo_contacted_group_id: updates.igrupo_contacted_group_id,
    });
    if (updates.igrupo_contacted !== undefined) {
      payload.contacted_by_integration = Boolean(updates.igrupo_contacted);
    }
  }

  const { data, error } = await supabase
    .from('service_visitors')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Erro ao atualizar contato:', error);
    throw error;
  }

  // Sincroniza contagem do culto da data anterior (se mudou) e da data atual
  try {
    if (currentRow?.visit_date && currentRow.visit_date !== data.visit_date) {
      await syncServiceMetricsFromContacts(supabase, currentRow.visit_date, currentRow.service_id);
    }
    if (
      'contact_type' in updates ||
      'contact_types' in updates ||
      'visit_date' in updates ||
      'is_archived' in updates ||
      'service_id' in updates
    ) {
      await syncServiceMetricsFromContacts(supabase, data.visit_date, data.service_id);
    }
  } catch (syncCountErr) {
    console.warn('Aviso ao sincronizar contagem após edição de contato:', syncCountErr);
  }

  const meta = extractVisitorRegionMeta(data);
  return { ...data, ...meta } as ServiceVisitor;
}

export async function archiveVisitor(id: string, isArchived: boolean): Promise<boolean> {
  const { data: currentRow } = await supabase
    .from('service_visitors')
    .select('visit_date, service_id')
    .eq('id', id)
    .maybeSingle();

  const { error } = await supabase
    .from('service_visitors')
    .update({
      is_archived: isArchived,
      archived_at: isArchived ? new Date().toISOString() : null
    })
    .eq('id', id);

  if (error) {
    console.error('Erro ao arquivar/restaurar contato:', error);
    throw error;
  }

  if (currentRow?.visit_date) {
    try {
      await syncServiceMetricsFromContacts(supabase, currentRow.visit_date, currentRow.service_id);
    } catch (syncCountErr) {
      console.warn('Aviso ao sincronizar contagem após arquivamento:', syncCountErr);
    }
  }

  return true;
}

export async function deleteVisitor(id: string): Promise<boolean> {
  const { data: currentRow } = await supabase
    .from('service_visitors')
    .select('visit_date, service_id')
    .eq('id', id)
    .maybeSingle();

  const { error } = await supabase
    .from('service_visitors')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao excluir contato:', error);
    throw error;
  }

  if (currentRow?.visit_date) {
    try {
      await syncServiceMetricsFromContacts(supabase, currentRow.visit_date, currentRow.service_id);
    } catch (syncCountErr) {
      console.warn('Aviso ao sincronizar contagem após exclusão:', syncCountErr);
    }
  }

  return true;
}

// ==========================================
// 6. GESTÃO DE ESCALAS (SCHEDULES)
// ==========================================

export async function fetchSchedules(teamFilter?: string, monthFilter?: string): Promise<Schedule[]> {
  try {
    let query = supabase
      .from('schedules')
      .select('*')
      .order('schedule_date', { ascending: true });

    if (teamFilter && teamFilter !== 'all') {
      query = query.eq('team', teamFilter);
    }

    if (monthFilter && monthFilter !== 'all') {
      const startOfMonth = `${monthFilter}-01`;
      const [year, month] = monthFilter.split('-').map(Number);
      const daysInMonth = new Date(year, month, 0).getDate();
      const endOfMonth = `${monthFilter}-${String(daysInMonth).padStart(2, '0')}`;
      query = query.gte('schedule_date', startOfMonth).lte('schedule_date', endOfMonth);
    }

    const { data, error } = await query;
    if (error) {
      console.error('Erro ao buscar escalas:', error);
      return [];
    }

    return (data || []).map((s: any) => ({
      ...s,
      volunteer_ids: Array.isArray(s.volunteer_ids) ? s.volunteer_ids : [],
      ministry_assignments: typeof s.ministry_assignments === 'object' && s.ministry_assignments !== null ? s.ministry_assignments : {}
    })) as Schedule[];
  } catch (err) {
    console.error('Falha ao listar escalas:', err);
    return [];
  }
}

export async function createSchedule(schedule: Omit<Schedule, 'id' | 'created_at' | 'updated_at'>): Promise<Schedule> {
  const { data, error } = await supabase
    .from('schedules')
    .insert([{
      ...schedule,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }])
    .select()
    .single();

  if (error) {
    console.error('Erro ao criar escala:', error);
    throw error;
  }

  return {
    ...data,
    volunteer_ids: Array.isArray(data.volunteer_ids) ? data.volunteer_ids : [],
    ministry_assignments: typeof data.ministry_assignments === 'object' && data.ministry_assignments !== null ? data.ministry_assignments : {}
  } as Schedule;
}

export async function updateSchedule(id: string, updates: Partial<Schedule>): Promise<Schedule> {
  const { data, error } = await supabase
    .from('schedules')
    .update({
      ...updates,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Erro ao atualizar escala:', error);
    throw error;
  }

  return {
    ...data,
    volunteer_ids: Array.isArray(data.volunteer_ids) ? data.volunteer_ids : [],
    ministry_assignments: typeof data.ministry_assignments === 'object' && data.ministry_assignments !== null ? data.ministry_assignments : {}
  } as Schedule;
}

export async function deleteSchedule(id: string): Promise<boolean> {
  const { error } = await supabase
    .from('schedules')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao excluir escala:', error);
    throw error;
  }
  return true;
}

