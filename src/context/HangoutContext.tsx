'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { 
  Service, 
  Ministry, 
  Volunteer, 
  ServiceVisitor, 
  Schedule,
  DashboardMetrics,
  HangoutPageKey,
  ServiceStatus
} from '@/types/hangout';
import { 
  fetchDashboardMetrics, 
  fetchServices, 
  fetchMinistries, 
  fetchVolunteers, 
  fetchVisitors, 
  fetchSchedules,
  createSchedule as apiCreateSchedule,
  updateSchedule as apiUpdateSchedule,
  deleteSchedule as apiDeleteSchedule,
  createService as apiCreateService,
  updateService as apiUpdateService,
  deleteService as apiDeleteService,
  updateServiceStatus as apiUpdateServiceStatus,
  saveMembersAttendanceOnly as apiSaveMembersAttendanceOnly,
  saveSingleMinistryCount as apiSaveSingleMinistryCount,
  saveServicePreacherOnly as apiSaveServicePreacherOnly,
  saveRemainingServiceData as apiSaveRemainingServiceData,
  createVolunteer as apiCreateVolunteer,
  updateVolunteer as apiUpdateVolunteer,
  deleteVolunteer as apiDeleteVolunteer,
  createVisitor as apiCreateVisitor,
  updateVisitor as apiUpdateVisitor,
  archiveVisitor as apiArchiveVisitor,
  deleteVisitor as apiDeleteVisitor
} from '@/lib/supabase/service';

interface HangoutContextType {
  activeTab: HangoutPageKey;
  setActiveTab: (tab: HangoutPageKey) => void;
  loading: boolean;
  services: Service[];
  ministries: Ministry[];
  volunteers: Volunteer[];
  visitors: ServiceVisitor[];
  schedules: Schedule[];
  metrics: DashboardMetrics;
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  refreshData: () => Promise<void>;
  
  // Ações de Cultos
  addService: (service: Omit<Service, 'id' | 'created_at'>) => Promise<void>;
  updateService: (id: string, updates: Partial<Service>) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  approveService: (id: string, reviewerId?: string) => Promise<void>;
  returnService: (id: string, reason: string, reviewerId?: string) => Promise<void>;
  saveMembersAttendance: (params: { serviceId?: string; serviceDate: string; servingTeam: string; membersCount: number }) => Promise<void>;
  saveSingleMinistry: (params: { serviceId?: string; serviceDate: string; servingTeam: string; ministryName: string; count: number }) => Promise<void>;
  savePreacher: (params: { serviceId?: string; serviceDate: string; servingTeam: string; preacherName: string }) => Promise<void>;
  saveRemainingService: (params: { serviceId?: string; serviceDate: string; servingTeam: string; preacherName?: string; totalVisitors: number; decisionsJesus: number; baptismDecisions: number; reconciliations: number; notes?: string }) => Promise<void>;

  // Ações de Escalas
  addSchedule: (schedule: Omit<Schedule, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  updateSchedule: (id: string, updates: Partial<Schedule>) => Promise<void>;
  deleteSchedule: (id: string) => Promise<void>;
  
  // Ações de Voluntários
  addVolunteer: (volunteer: Omit<Volunteer, 'id' | 'created_at' | 'ministries'> & { ministries?: string[] }, ministryIds?: string[]) => Promise<{ merged: boolean; name: string }>;
  updateVolunteer: (id: string, updates: Partial<Volunteer>) => Promise<void>;
  deleteVolunteer: (id: string) => Promise<void>;
  
  // Ações da Ficha do Visitante
  addVisitor: (visitor: Omit<ServiceVisitor, 'id' | 'created_at'>) => Promise<void>;
  updateVisitor: (id: string, updates: Partial<ServiceVisitor>) => Promise<void>;
  archiveVisitor: (id: string, isArchived: boolean) => Promise<void>;
  deleteVisitor: (id: string) => Promise<void>;
}

const HangoutContext = createContext<HangoutContextType | undefined>(undefined);

export function HangoutProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTab] = useState<HangoutPageKey>('dashboard');
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  
  const [services, setServices] = useState<Service[]>([]);
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [visitors, setVisitors] = useState<ServiceVisitor[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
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
  });

  const refreshData = useCallback(async () => {
    try {
      setLoading(true);
      const [
        dashMetrics, 
        servList, 
        minList, 
        volList, 
        visList,
        schedList
      ] = await Promise.all([
        fetchDashboardMetrics(selectedMonth),
        fetchServices(),
        fetchMinistries(),
        fetchVolunteers(),
        fetchVisitors(true), // Inclui todos para filtrar na view
        fetchSchedules()
      ]);

      setMetrics(dashMetrics);
      setServices(servList);
      setMinistries(minList);
      setVolunteers(volList);
      setVisitors(visList);
      setSchedules(schedList);
    } catch (err) {
      console.error('Erro ao carregar dados do Hangout:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleVisitorsUpdated = () => {
      refreshData();
    };
    window.addEventListener('hangout-visitors-updated', handleVisitorsUpdated);
    return () => window.removeEventListener('hangout-visitors-updated', handleVisitorsUpdated);
  }, [refreshData]);

  // Handler: Criar Culto
  const addService = async (service: Omit<Service, 'id' | 'created_at'>) => {
    await apiCreateService(service);
    await refreshData();
  };

  // Handler: Editar Culto
  const updateService = async (id: string, updates: Partial<Service>) => {
    await apiUpdateService(id, updates);
    await refreshData();
  };

  // Handler: Excluir Culto
  const deleteService = async (id: string) => {
    await apiDeleteService(id);
    await refreshData();
  };

  // Handler: Aprovar Culto
  const approveService = async (id: string, reviewerId?: string) => {
    await apiUpdateServiceStatus(id, 'approved', reviewerId);
    await refreshData();
  };

  // Handler: Devolver Culto com Motivo
  const returnService = async (id: string, reason: string, reviewerId?: string) => {
    await apiUpdateServiceStatus(id, 'returned', reviewerId, reason);
    await refreshData();
  };

  // Handler: Salvar apenas Quantidade de Pessoas no Culto (Membros)
  const saveMembersAttendance = async (params: {
    serviceId?: string;
    serviceDate: string;
    servingTeam: string;
    membersCount: number;
  }) => {
    await apiSaveMembersAttendanceOnly(params);
    await refreshData();
  };

  // Handler: Salvar apenas o nome de quem está ministrando
  const savePreacher = async (params: {
    serviceId?: string;
    serviceDate: string;
    servingTeam: string;
    preacherName: string;
  }) => {
    await apiSaveServicePreacherOnly(params);
    await refreshData();
  };

  // Handler: Salvar apenas 1 Ministério (Unitário)
  const saveSingleMinistry = async (params: {
    serviceId?: string;
    serviceDate: string;
    servingTeam: string;
    ministryName: string;
    count: number;
  }) => {
    await apiSaveSingleMinistryCount(params);
    await refreshData();
  };

  // Handler: Salvar Restante dos Dados do Culto
  const saveRemainingService = async (params: {
    serviceId?: string;
    serviceDate: string;
    servingTeam: string;
    preacherName?: string;
    totalVisitors: number;
    decisionsJesus: number;
    baptismDecisions: number;
    reconciliations: number;
    notes?: string;
  }) => {
    await apiSaveRemainingServiceData(params);
    await refreshData();
  };

  // Handler: Cadastrar Voluntário
  const addVolunteer = async (volunteer: Omit<Volunteer, 'id' | 'created_at' | 'ministries'> & { ministries?: string[] }, ministryIds?: string[]) => {
    const result = await apiCreateVolunteer(volunteer, ministryIds);
    await refreshData();
    return result;
  };

  // Handler: Atualizar Voluntário
  const updateVolunteer = async (id: string, updates: Partial<Volunteer>) => {
    await apiUpdateVolunteer(id, updates);
    await refreshData();
  };

  // Handler: Excluir Voluntário
  const deleteVolunteer = async (id: string) => {
    await apiDeleteVolunteer(id);
    await refreshData();
  };

  // Handler: Cadastrar Ficha de Visitante
  const addVisitor = async (visitor: Omit<ServiceVisitor, 'id' | 'created_at'>) => {
    await apiCreateVisitor(visitor);
    await refreshData();
  };

  // Handler: Atualizar Ficha de Visitante
  const updateVisitor = async (id: string, updates: Partial<ServiceVisitor>) => {
    await apiUpdateVisitor(id, updates);
    await refreshData();
  };

  // Handler: Arquivar/Restaurar Visitante
  const archiveVisitor = async (id: string, isArchived: boolean) => {
    await apiArchiveVisitor(id, isArchived);
    await refreshData();
  };

  // Handler: Excluir Visitante
  const deleteVisitor = async (id: string) => {
    await apiDeleteVisitor(id);
    await refreshData();
  };

  // Handlers: Escalas
  const addSchedule = async (schedule: Omit<Schedule, 'id' | 'created_at' | 'updated_at'>) => {
    await apiCreateSchedule(schedule);
    await refreshData();
  };

  const updateSchedule = async (id: string, updates: Partial<Schedule>) => {
    await apiUpdateSchedule(id, updates);
    await refreshData();
  };

  const deleteSchedule = async (id: string) => {
    await apiDeleteSchedule(id);
    await refreshData();
  };

  return (
    <HangoutContext.Provider value={{
      activeTab,
      setActiveTab,
      loading,
      services,
      ministries,
      volunteers,
      visitors,
      schedules,
      metrics,
      selectedMonth,
      setSelectedMonth,
      refreshData,
      addService,
      updateService,
      deleteService,
      approveService,
      returnService,
      saveMembersAttendance,
      saveSingleMinistry,
      savePreacher,
      saveRemainingService,
      addSchedule,
      updateSchedule,
      deleteSchedule,
      addVolunteer,
      updateVolunteer,
      deleteVolunteer,
      addVisitor,
      updateVisitor,
      archiveVisitor,
      deleteVisitor
    }}>
      {children}
    </HangoutContext.Provider>
  );
}

export function useHangout() {
  const context = useContext(HangoutContext);
  if (!context) {
    throw new Error('useHangout deve ser usado dentro de HangoutProvider');
  }
  return context;
}
