'use client';

import React, { useState, useMemo } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { Schedule, Volunteer } from '@/types/hangout';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import { 
  Calendar, 
  Plus, 
  Clock, 
  Users, 
  Layers, 
  Building2, 
  Search, 
  Filter, 
  CheckCircle2, 
  Edit3, 
  Trash2, 
  UserMinus, 
  X, 
  AlertTriangle, 
  Loader2, 
  Sparkles, 
  ChevronRight, 
  Check, 
  ShieldCheck,
  UserCheck,
  CalendarDays
} from 'lucide-react';

const TEAMS = ['Time 1', 'Time 2', 'Time 3', 'Time 4'];

const MONTHS_LIST = [
  { key: '2026-12', label: 'Dezembro de 2026', year: 2026, month: 12 },
  { key: '2027-01', label: 'Janeiro de 2027', year: 2027, month: 1 },
  { key: '2027-02', label: 'Fevereiro de 2027', year: 2027, month: 2 },
  { key: '2027-03', label: 'Março de 2027', year: 2027, month: 3 },
  { key: '2027-04', label: 'Abril de 2027', year: 2027, month: 4 },
  { key: '2027-05', label: 'Maio de 2027', year: 2027, month: 5 },
  { key: '2027-06', label: 'Junho de 2027', year: 2027, month: 6 },
  { key: '2027-07', label: 'Julho de 2027', year: 2027, month: 7 },
  { key: '2027-08', label: 'Agosto de 2027', year: 2027, month: 8 },
  { key: '2027-09', label: 'Setembro de 2027', year: 2027, month: 9 },
  { key: '2027-10', label: 'Outubro de 2027', year: 2027, month: 10 },
  { key: '2027-11', label: 'Novembro de 2027', year: 2027, month: 11 },
  { key: '2027-12', label: 'Dezembro de 2027', year: 2027, month: 12 },
];

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const SchedulesView: React.FC = () => {
  const { schedules, addSchedule, updateSchedule, deleteSchedule, volunteers } = useHangout();
  const { profile } = useAuth();

  const isVolunteer = profile?.role === 'volunteer';
  const isTeamLeader = profile?.role === 'lider_time';
  const isBaseLeader = profile?.role === 'lider_base';

  // Time do usuário logado
  const userTeam = profile?.team;

  // Encontrar ID do voluntário logado (para voluntários)
  const currentVolunteerId = useMemo(() => {
    if (!profile) return null;
    const match = volunteers.find(
      (v) => (v.profile_id && v.profile_id === profile.id) || 
             (v.full_name && v.full_name.toLowerCase() === profile.full_name.toLowerCase())
    );
    return match ? match.id : profile.id;
  }, [profile, volunteers]);

  // Seletores de data inteligentes (Mês atual automático e Dia com suporte a anos bissextos)
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => {
    const now = new Date();
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return MONTHS_LIST.some((m) => m.key === key) ? key : '2026-12';
  });
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>(
    isTeamLeader && userTeam ? userTeam : 'all'
  );
  const [searchTerm, setSearchTerm] = useState('');

  // Modais
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [scheduleToDelete, setScheduleToDelete] = useState<Schedule | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form State
  const [formDate, setFormDate] = useState('2027-01-03');
  const [formTeam, setFormTeam] = useState<string>(
    isTeamLeader && userTeam ? userTeam : 'Time 1'
  );
  const [formTitle, setFormTitle] = useState('Escala Culto Domingo');
  const [formTime, setFormTime] = useState('19:30');
  const [formNotes, setFormNotes] = useState('');
  
  // Seleção de voluntários por ministério na escala: Record<ministryName, volunteerId[]>
  const [formMinistryAssignments, setFormMinistryAssignments] = useState<Record<string, string[]>>({});
  const [activeMinistryTab, setActiveMinistryTab] = useState<string>(OFFICIAL_MINISTRIES[0].name);

  // Cálculo dos dias reais do mês selecionado (respeitando anos bissextos)
  const currentMonthInfo = useMemo(() => {
    return MONTHS_LIST.find((m) => m.key === selectedMonthKey) || MONTHS_LIST[1];
  }, [selectedMonthKey]);

  const daysInMonthList = useMemo(() => {
    const { year, month } = currentMonthInfo;
    const totalDays = new Date(year, month, 0).getDate(); // dias reais
    const days = [];

    for (let day = 1; day <= totalDays; day++) {
      const dateObj = new Date(year, month - 1, day);
      const weekdayStr = WEEKDAYS[dateObj.getDay()];
      const dayStr = String(day).padStart(2, '0');
      days.push({
        dayNumber: day,
        dayStr,
        fullDate: `${currentMonthInfo.key}-${dayStr}`,
        weekday: weekdayStr,
        isSunday: dateObj.getDay() === 0
      });
    }

    return days;
  }, [currentMonthInfo]);

  // Voluntários disponíveis para escalar:
  // "O líder de time não poderá escalar voluntários de outros times."
  const availableVolunteersForSelectedTeam = useMemo(() => {
    return volunteers.filter((v) => {
      const matchTeam = v.team === formTeam;
      const isActive = v.status !== 'inactive';
      return matchTeam && isActive;
    });
  }, [volunteers, formTeam]);

  // Lista de todos os IDs de voluntários selecionados na escala do form
  const formSelectedVolunteerIds = useMemo(() => {
    const setIds = new Set<string>();
    Object.values(formMinistryAssignments).forEach((ids) => {
      ids.forEach((id) => setIds.add(id));
    });
    return Array.from(setIds);
  }, [formMinistryAssignments]);

  // Abrir Modal de Criação
  const handleOpenCreateModal = (preselectedDate?: string) => {
    setEditingSchedule(null);
    setFormDate(preselectedDate || `${currentMonthInfo.key}-03`);
    setFormTeam(isTeamLeader && userTeam ? userTeam : 'Time 1');
    setFormTitle('Escala de Culto');
    setFormTime('19:30');
    setFormNotes('');

    const initialAssignments: Record<string, string[]> = {};
    OFFICIAL_MINISTRIES.forEach((m) => {
      initialAssignments[m.name] = [];
    });
    setFormMinistryAssignments(initialAssignments);
    setIsModalOpen(true);
  };

  // Abrir Modal de Edição
  const handleOpenEditModal = (schedule: Schedule) => {
    setEditingSchedule(schedule);
    setFormDate(schedule.schedule_date);
    setFormTeam(schedule.team);
    setFormTitle(schedule.title || 'Escala de Culto');
    setFormTime(schedule.service_time || '19:30');
    setFormNotes(schedule.notes || '');

    const assignments: Record<string, string[]> = {};
    OFFICIAL_MINISTRIES.forEach((m) => {
      assignments[m.name] = (schedule.ministry_assignments && schedule.ministry_assignments[m.name]) || [];
    });
    setFormMinistryAssignments(assignments);
    setIsModalOpen(true);
  };

  // Toggle voluntário em ministério no formulário
  const toggleVolunteerInForm = (ministryName: string, volunteerId: string) => {
    setFormMinistryAssignments((prev) => {
      const currentList = prev[ministryName] || [];
      const isAlreadyIn = currentList.includes(volunteerId);
      const updatedList = isAlreadyIn
        ? currentList.filter((id) => id !== volunteerId)
        : [...currentList, volunteerId];

      return {
        ...prev,
        [ministryName]: updatedList
      };
    });
  };

  // Remover voluntário diretamente de uma escala salva
  const handleRemoveVolunteerFromSchedule = async (schedule: Schedule, volunteerId: string) => {
    try {
      const updatedIds = schedule.volunteer_ids.filter((id) => id !== volunteerId);
      const updatedAssignments: Record<string, string[]> = {};

      Object.entries(schedule.ministry_assignments || {}).forEach(([mName, ids]) => {
        updatedAssignments[mName] = ids.filter((id) => id !== volunteerId);
      });

      await updateSchedule(schedule.id, {
        volunteer_ids: updatedIds,
        ministry_assignments: updatedAssignments
      });
    } catch (err) {
      console.error('Erro ao remover voluntário da escala:', err);
      alert('Erro ao remover voluntário da escala.');
    }
  };

  // Salvar Escala (Criar ou Atualizar)
  const handleSubmitSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);

      const payload = {
        schedule_date: formDate,
        team: formTeam,
        title: formTitle.trim() || 'Escala de Culto',
        service_time: formTime,
        volunteer_ids: formSelectedVolunteerIds,
        ministry_assignments: formMinistryAssignments,
        notes: formNotes.trim() || undefined,
        status: 'confirmed' as const,
        created_by: profile?.id,
        created_by_name: profile?.full_name || 'Líder'
      };

      if (editingSchedule) {
        await updateSchedule(editingSchedule.id, payload);
      } else {
        await addSchedule(payload);
      }

      setIsModalOpen(false);
      setEditingSchedule(null);
    } catch (err) {
      console.error('Erro ao salvar escala:', err);
      alert('Erro ao salvar escala.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirmar Exclusão de Escala
  const handleConfirmDelete = async () => {
    if (!scheduleToDelete) return;
    try {
      setIsDeleting(true);
      await deleteSchedule(scheduleToDelete.id);
      setScheduleToDelete(null);
    } catch (err) {
      console.error('Erro ao excluir escala:', err);
      alert('Erro ao excluir escala.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtragem das escalas
  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => {
      // 1. REGRA PARA VOLUNTÁRIOS:
      // Voluntários podem consultar as escalas do seu time em modo somente leitura
      if (isVolunteer && userTeam) {
        if (s.team !== userTeam) return false;
      }

      // 2. REGRA PARA LÍDER DE TIME:
      // Líder de time só vê escalas do seu próprio time
      if (isTeamLeader && userTeam) {
        if (s.team !== userTeam) return false;
      } else if (selectedTeamFilter !== 'all') {
        if (s.team !== selectedTeamFilter) return false;
      }

      // 3. Filtro por Mês
      const matchesMonth = s.schedule_date.startsWith(selectedMonthKey);

      // 4. Filtro por Dia
      let matchesDay = true;
      if (selectedDay !== 'all') {
        matchesDay = s.schedule_date === selectedDay;
      }

      // 5. Busca
      const q = searchTerm.toLowerCase();
      const matchesSearch = 
        !q || 
        s.title.toLowerCase().includes(q) ||
        s.team.toLowerCase().includes(q) ||
        (s.notes && s.notes.toLowerCase().includes(q));

      return matchesMonth && matchesDay && matchesSearch;
    });
  }, [
    schedules, 
    isVolunteer, 
    currentVolunteerId, 
    isTeamLeader, 
    userTeam, 
    selectedTeamFilter, 
    selectedMonthKey, 
    selectedDay, 
    searchTerm
  ]);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 sm:text-2xl">Escalas de Culto</h2>
            <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800">
              {isVolunteer ? 'Suas Escalas' : isTeamLeader ? `Líder: ${userTeam}` : 'Gestão Geral'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {isVolunteer 
              ? 'Acompanhe as datas e horários dos cultos em que você está escalado para servir' 
              : 'Organização dos voluntários escalados por data, time e ministério'}
          </p>
        </div>

        {/* Botão de Criar Escala (Apenas Líderes) */}
        {!isVolunteer && (
          <button
            onClick={() => handleOpenCreateModal()}
            className="flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Criar Nova Escala</span>
          </button>
        )}
      </div>

      {/* Barra de Filtros: Seletor de Mês, Seletor de Dia e Time */}
      <div className="flex flex-col gap-3.5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* 1. SELETOR DE MÊS */}
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-blue-600" />
              <label className="text-xs font-bold text-slate-700">Mês:</label>
              <select
                value={selectedMonthKey}
                onChange={(e) => {
                  setSelectedMonthKey(e.target.value);
                  setSelectedDay('all');
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                {MONTHS_LIST.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. SELETOR DE DIA (DIAS REAIS COM ANOS BISSEXTOS) */}
            <div className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-slate-400" />
              <label className="text-xs font-bold text-slate-700">Dia:</label>
              <select
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">Todos os dias do mês ({daysInMonthList.length} dias)</option>
                {daysInMonthList.map((d) => (
                  <option key={d.fullDate} value={d.fullDate}>
                    Dia {d.dayStr} ({d.weekday}) {d.isSunday ? '⭐ Culto' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Filtro por Time (Apenas para Líder Base) */}
            {isBaseLeader && (
              <div className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-slate-400" />
                <select
                  value={selectedTeamFilter}
                  onChange={(e) => setSelectedTeamFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">Todos os Times</option>
                  {TEAMS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Atalho para o time do líder */}
          {isTeamLeader && (
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
              <Layers className="h-3.5 w-3.5 text-amber-600" />
              <span>Seu Time: {userTeam}</span>
            </div>
          )}
        </div>

        {/* Busca por título da escala */}
        <div className="relative pt-1 border-t border-slate-100">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar escala por título, data ou anotações..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Regra de visualização do voluntário */}
      {isVolunteer && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 leading-relaxed">
          <p className="font-bold flex items-center gap-1.5 text-blue-950 mb-1">
            <Sparkles className="h-4 w-4 text-blue-600" />
            Consulta de Escalas do {userTeam || 'Seu Time'} (Modo Leitura)
          </p>
          <p>
            Você pode consultar as datas, horários e voluntários escalados para os cultos do seu time. A edição e criação de escalas é exclusiva da liderança.
          </p>
        </div>
      )}

      {/* Lista de Escalas */}
      <div className="space-y-4">
        {filteredSchedules.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-400 bg-white">
            <Calendar className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">Nenhuma escala encontrada</p>
            <p className="text-xs text-slate-500">
              {isVolunteer 
                ? 'Você não possui escalas programadas para o filtro selecionado.' 
                : 'Clique em "Criar Nova Escala" para organizar a equipe do culto.'}
            </p>
          </div>
        ) : (
          filteredSchedules.map((schedule) => {
            const dateObj = new Date(`${schedule.schedule_date}T12:00:00`);
            const weekday = WEEKDAYS[dateObj.getDay()];
            const volunteerCount = schedule.volunteer_ids ? schedule.volunteer_ids.length : 0;
            const assignments = schedule.ministry_assignments || {};

            return (
              <div 
                key={schedule.id}
                className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs transition-all hover:shadow-md"
              >
                {/* Linha Principal da Escala */}
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm font-black text-center shrink-0">
                      <span className="text-[10px] uppercase font-bold text-blue-200">{weekday}</span>
                      <span className="text-base leading-none">
                        {schedule.schedule_date.split('-')[2]}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-slate-900 text-base">{schedule.title}</h3>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200">
                          ⚡ {schedule.team}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                          Confirmada
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                        <span className="flex items-center gap-1 font-semibold text-slate-700">
                          <Clock className="h-3.5 w-3.5 text-blue-600" />
                          {schedule.service_time}
                        </span>
                        • Data: {new Date(`${schedule.schedule_date}T12:00:00`).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                  </div>

                  {/* Badges e Ações */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                      🛡️ {volunteerCount} voluntários escalados
                    </span>

                    {/* Ações para Líder de Time e Líder Base */}
                    {!isVolunteer && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(schedule)}
                          className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-white transition-colors"
                          title="Editar escala e voluntários"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-slate-600" />
                          <span>Editar</span>
                        </button>

                        <button
                          onClick={() => setScheduleToDelete(schedule)}
                          className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors"
                          title="Excluir escala"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Detalhamento por Ministérios na Escala */}
                <div className="p-5 bg-slate-50/50">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Escalação por Ministério ({schedule.team})
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                    {OFFICIAL_MINISTRIES.map((min) => {
                      const volIds = assignments[min.name] || [];
                      const minVolunteers = volunteers.filter((v) => volIds.includes(v.id));
                      const hasVols = minVolunteers.length > 0;

                      return (
                        <div 
                          key={min.name}
                          className={`rounded-2xl border p-3 bg-white transition-all ${
                            hasVols ? 'border-blue-200 shadow-xs' : 'border-slate-200/60 opacity-60'
                          }`}
                        >
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                            <span className="font-bold text-slate-900 text-xs">{min.name}</span>
                            <span className={`rounded-full px-2 py-0.2 text-[10px] font-black ${
                              hasVols ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                              {minVolunteers.length}
                            </span>
                          </div>

                          <div className="mt-2 space-y-1">
                            {minVolunteers.length === 0 ? (
                              <p className="text-[10px] italic text-slate-400">Ninguém escalado</p>
                            ) : (
                              minVolunteers.map((vol) => (
                                <div key={vol.id} className="flex items-center justify-between group">
                                  <span className="text-[11px] font-medium text-slate-800 truncate">
                                    • {vol.full_name || vol.name}
                                  </span>

                                  {/* Remover voluntário da escala (apenas líder) */}
                                  {!isVolunteer && (
                                    <button
                                      onClick={() => handleRemoveVolunteerFromSchedule(schedule, vol.id)}
                                      title="Remover voluntário desta escala"
                                      className="opacity-0 group-hover:opacity-100 text-rose-500 hover:text-rose-700 transition-opacity p-0.5"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {schedule.notes && (
                    <div className="mt-3 rounded-xl bg-white p-3 border border-slate-200 text-xs text-slate-700">
                      <span className="font-bold text-slate-900">Orientações da Liderança:</span> {schedule.notes}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL DE CRIAÇÃO / EDIÇÃO DE ESCALA */}
      {/* ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm">
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-100">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5 sm:px-8 shrink-0 bg-white">
              <div>
                <h3 className="text-lg font-black text-slate-900 sm:text-xl">
                  {editingSchedule ? 'Editar Escala de Culto' : 'Criar Nova Escala de Culto'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isTeamLeader 
                    ? `Selecione os voluntários do ${userTeam} para servir na data`
                    : 'Defina a data e selecione os voluntários da equipe'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Form com rolagem */}
            <form id="schedule-form" onSubmit={handleSubmitSchedule} className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-5">
              {/* 1. Time da Escala */}
              <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
                <label className="text-xs font-bold uppercase text-blue-900 flex items-center gap-1.5 mb-2">
                  <Layers className="h-4 w-4 text-blue-600" />
                  <span>Time Responsável por esta Escala *</span>
                </label>
                {isTeamLeader ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-amber-900 flex items-center justify-between">
                    <span>⚡ Escala vinculada ao seu time: <strong>{userTeam}</strong></span>
                    <span className="text-[10px] bg-amber-200 text-amber-900 px-2.5 py-0.5 rounded-full font-black">
                      Líder do Time
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TEAMS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setFormTeam(t);
                          // reset selections se trocar time
                          const emptyMin: Record<string, string[]> = {};
                          OFFICIAL_MINISTRIES.forEach((m) => { emptyMin[m.name] = []; });
                          setFormMinistryAssignments(emptyMin);
                        }}
                        className={`rounded-xl py-2 px-3 text-xs font-bold transition-all ${
                          formTeam === t 
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' 
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Data, Horário e Título */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-600">Data do Culto *</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-600">Horário</label>
                  <input
                    type="text"
                    required
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-600">Identificação da Escala</label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ex: Escala Culto Domingo Noite"
                    className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* 3. SELEÇÃO DOS VOLUNTÁRIOS POR MINISTÉRIO */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h4 className="font-black text-slate-900 text-sm flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-blue-600" />
                      <span>Distribuir Voluntários nos 9 Ministérios</span>
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Mostrando apenas voluntários cadastrados no <strong>{formTeam}</strong>.
                    </p>
                  </div>

                  <span className="rounded-full bg-blue-600 px-3.5 py-1 text-xs font-black text-white shadow-xs">
                    {formSelectedVolunteerIds.length} Voluntários Escalados
                  </span>
                </div>

                {/* Abas dos 9 Ministérios */}
                <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-100">
                  {OFFICIAL_MINISTRIES.map((min) => {
                    const count = (formMinistryAssignments[min.name] || []).length;
                    const isActive = activeMinistryTab === min.name;

                    return (
                      <button
                        key={min.name}
                        type="button"
                        onClick={() => setActiveMinistryTab(min.name)}
                        className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all shrink-0 ${
                          isActive
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <span>{min.name}</span>
                        {count > 0 && (
                          <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                            isActive ? 'bg-white text-blue-700' : 'bg-blue-600 text-white'
                          }`}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Voluntários do Time para Marcar no Ministério Selecionado */}
                <div className="mt-4">
                  <p className="text-xs font-bold text-slate-700 mb-2">
                    Voluntários do <strong>{formTeam}</strong> para <strong>{activeMinistryTab}</strong>:
                  </p>

                  {availableVolunteersForSelectedTeam.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Nenhum voluntário cadastrado no {formTeam}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                      {availableVolunteersForSelectedTeam.map((v) => {
                        const isChecked = (formMinistryAssignments[activeMinistryTab] || []).includes(v.id);

                        return (
                          <label
                            key={v.id}
                            className={`flex items-center justify-between rounded-xl p-2.5 border text-xs cursor-pointer transition-all ${
                              isChecked
                                ? 'border-blue-500 bg-blue-50/70 text-blue-950 font-bold shadow-xs'
                                : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center gap-2 overflow-hidden">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleVolunteerInForm(activeMinistryTab, v.id)}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <div className="truncate">
                                <span className="block truncate">{v.full_name || v.name}</span>
                                <span className="text-[10px] text-slate-400 font-normal">
                                  {v.ministry || 'Sem ministério fixo'}
                                </span>
                              </div>
                            </div>
                            {isChecked && (
                              <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0 ml-1" />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Observações */}
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500">Orientações para a Equipe</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Orientações de horário de chegada, vestimenta, ensaio ou reuniões pré-culto..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </form>

            {/* Rodapé Fixo */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-4 sm:px-8 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-white transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="schedule-form"
                disabled={isSubmitting}
                className="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50 transition-all active:scale-95"
              >
                {isSubmitting ? 'Salvando...' : editingSchedule ? 'Salvar Alterações' : 'Salvar Escala'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE ESCALA */}
      {/* ========================================================= */}
      {scheduleToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-100">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 mb-4">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-black text-slate-900">Excluir Escala</h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Deseja excluir a escala de <strong>{new Date(`${scheduleToDelete.schedule_date}T12:00:00`).toLocaleDateString('pt-BR')}</strong> ({scheduleToDelete.title}) do {scheduleToDelete.team}?
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setScheduleToDelete(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-rose-600/30 hover:bg-rose-700 disabled:opacity-50"
              >
                {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Excluir Escala</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
