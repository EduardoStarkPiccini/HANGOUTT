'use client';

import { authFetch } from '@/lib/supabase/authFetch';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import {
  INTEGRATION_PERIOD_MONTHS,
  type IntegrationSheetRow,
  type IntegrationStatus,
} from '@/lib/integrationSeed';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';

const STATUS_META: Record<
  IntegrationStatus,
  {
    label: string;
    headerClass: string;
    activeCellClass: string;
    badgeClass: string;
  }
> = {
  pendente: {
    label: 'NÃO MARCADO',
    headerClass: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
    activeCellClass: 'bg-slate-100 text-slate-700 font-bold dark:bg-slate-800 dark:text-slate-200',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
  },
  enviado: {
    label: 'ENVIADO',
    headerClass: 'bg-yellow-300 text-slate-950 dark:bg-yellow-500/80 dark:text-slate-950',
    activeCellClass: 'bg-yellow-300 text-slate-950 font-black dark:bg-yellow-500/75 dark:text-slate-950',
    badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-300 dark:bg-yellow-500/20 dark:text-yellow-300 dark:border-yellow-500/40',
  },
  integrado: {
    label: 'INTEGRADO',
    headerClass: 'bg-[#7fcb55] text-slate-950 dark:bg-emerald-500/80 dark:text-slate-950',
    activeCellClass: 'bg-[#7fcb55] text-slate-950 font-black dark:bg-emerald-500/75 dark:text-slate-950',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
  },
  nao_integrado: {
    label: 'NÃO INTEGRADO',
    headerClass: 'bg-red-600 text-white dark:bg-red-600/85 dark:text-white',
    activeCellClass: 'bg-red-600 text-white font-black dark:bg-red-600/80 dark:text-white',
    badgeClass: 'bg-red-100 text-red-900 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40',
  },
};

function getInitialIntegrationMonth(): string {
  const now = new Date();
  const nowKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return INTEGRATION_PERIOD_MONTHS.some((m) => m.key === nowKey) ? nowKey : '2026-12';
}

function buildWhatsAppUrl(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${full}`;
}

export const IntegrationView: React.FC = () => {
  const { visitors } = useHangout();

  const [selectedMonth, setSelectedMonth] = useState<string>(getInitialIntegrationMonth);
  const [rows, setRows] = useState<IntegrationSheetRow[]>([]);
  const [countsByMonth, setCountsByMonth] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | IntegrationStatus>('all');

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingRow, setEditingRow] = useState<IntegrationSheetRow | null>(null);
  const [formMonth, setFormMonth] = useState<string>(getInitialIntegrationMonth);
  const [formName, setFormName] = useState<string>('');
  const [formPhone, setFormPhone] = useState<string>('');
  const [formMinistry, setFormMinistry] = useState<string>('-');
  const [formStatus, setFormStatus] = useState<IntegrationStatus>('enviado');
  const [formObservation, setFormObservation] = useState<string>('');
  const [isSubmittingModal, setIsSubmittingModal] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fetchSheet = useCallback(async (month: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/integration/sheet?month=${encodeURIComponent(month)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao carregar planilha de integração');
      }
      setRows(data.rows || []);
      setCountsByMonth(data.countsByMonth || {});
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao conectar com a planilha.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSheet(selectedMonth);
  }, [selectedMonth, fetchSheet]);

  const currentMonthIndex = INTEGRATION_PERIOD_MONTHS.findIndex((m) => m.key === selectedMonth);
  const currentMonthLabel = INTEGRATION_PERIOD_MONTHS[currentMonthIndex]?.label || 'Novembro de 2026';

  const handlePrevMonth = () => {
    if (currentMonthIndex > 0) {
      setSelectedMonth(INTEGRATION_PERIOD_MONTHS[currentMonthIndex - 1].key);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIndex >= 0 && currentMonthIndex < INTEGRATION_PERIOD_MONTHS.length - 1) {
      setSelectedMonth(INTEGRATION_PERIOD_MONTHS[currentMonthIndex + 1].key);
    }
  };

  const summary = useMemo(() => {
    let pendente = 0;
    let enviado = 0;
    let integrado = 0;
    let naoIntegrado = 0;
    for (const r of rows) {
      if (r.status === 'pendente') pendente += 1;
      else if (r.status === 'enviado') enviado += 1;
      else if (r.status === 'integrado') integrado += 1;
      else if (r.status === 'nao_integrado') naoIntegrado += 1;
    }
    return {
      total: rows.length,
      pendente,
      enviado,
      integrado,
      naoIntegrado,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.ministry.toLowerCase().includes(q) ||
        r.observation.toLowerCase().includes(q)
      );
    });
  }, [rows, searchTerm, statusFilter]);

  const handleQuickStatusChange = async (row: IntegrationSheetRow, nextStatus: IntegrationStatus) => {
    if (row.status === nextStatus) return;
    const prevRows = rows;
    setSavingId(row.id);
    setRows((curr) => curr.map((r) => (r.id === row.id ? { ...r, status: nextStatus } : r)));

    try {
      const res = await authFetch('/api/integration/sheet', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar status');
      if (data.row) {
        setRows((curr) => curr.map((r) => (r.id === row.id ? data.row : r)));
      }
    } catch (err: unknown) {
      setRows(prevRows);
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setSavingId(null);
    }
  };

  const openCreateModal = () => {
    setEditingRow(null);
    setFormMonth(selectedMonth);
    setFormName('');
    setFormPhone('');
    setFormMinistry('-');
    setFormStatus('enviado');
    setFormObservation('');
    setIsModalOpen(true);
  };

  const openEditModal = (row: IntegrationSheetRow) => {
    setEditingRow(row);
    setFormMonth(row.month || selectedMonth);
    setFormName(row.name);
    setFormPhone(row.phone);
    setFormMinistry(row.ministry || '-');
    setFormStatus(row.status);
    setFormObservation(row.observation);
    setIsModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setErrorMsg('Informe o nome completo.');
      return;
    }

    setIsSubmittingModal(true);
    setErrorMsg(null);

    try {
      if (editingRow) {
        const res = await authFetch('/api/integration/sheet', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingRow.id,
            month: formMonth,
            name: formName.trim(),
            phone: formPhone.trim(),
            ministry: formMinistry.trim() || '-',
            status: formStatus,
            observation: formObservation.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao atualizar registro');
      } else {
        const res = await authFetch('/api/integration/sheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            month: formMonth,
            name: formName.trim(),
            phone: formPhone.trim(),
            ministry: formMinistry.trim() || '-',
            status: formStatus,
            observation: formObservation.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro ao criar registro');
      }

      setIsModalOpen(false);
      if (formMonth !== selectedMonth) {
        setSelectedMonth(formMonth);
      } else {
        await fetchSheet(selectedMonth);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setIsSubmittingModal(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    setSavingId(id);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/integration/sheet?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir linha');
      setConfirmDeleteId(null);
      await fetchSheet(selectedMonth);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir linha.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header + Seletor de Meses */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
              Integração Hangout
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Planilha Outside
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Users className="h-3 w-3" />
              {visitors.length} visitantes no sistema
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Controle mensal da Planilha Voluntários - Integração Outside (Novembro e Dezembro de 2026 e todos os meses de 2027)
          </p>
        </div>

        {/* Seletor de Mês + Botão Adicionar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={currentMonthIndex <= 0}
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5 px-2">
              <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Selecionar mês da planilha"
                className="bg-transparent pr-1 text-sm font-bold text-slate-900 focus:outline-none dark:text-white"
              >
                {INTEGRATION_PERIOD_MONTHS.map((m) => (
                  <option key={m.key} value={m.key} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                    {m.label} ({countsByMonth[m.key] ?? 0})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={currentMonthIndex < 0 || currentMonthIndex >= INTEGRATION_PERIOD_MONTHS.length - 1}
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Adicionar Pessoa
          </button>
        </div>
      </div>

      {/* Barra Rápida dos Meses (Nov-Dez/2026 + 2027 inteiro) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {INTEGRATION_PERIOD_MONTHS.map((m) => {
          const active = m.key === selectedMonth;
          const count = countsByMonth[m.key] ?? 0;
          const shortLabel = m.label.slice(0, 3) + '/' + m.key.slice(2, 4);
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setSelectedMonth(m.key)}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                active
                  ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500/50 dark:hover:text-blue-300'
              }`}
            >
              <span>{shortLabel}</span>
              <span
                className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* KPIs do Mês Selecionado (clicáveis para filtrar) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'all'
              ? 'border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/30'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Total ({currentMonthLabel})
          </p>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{summary.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'enviado' ? 'all' : 'enviado'))}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'enviado'
              ? 'border-yellow-500 bg-yellow-50 ring-2 ring-yellow-500/25 dark:border-yellow-500 dark:bg-yellow-950/30'
              : 'border-slate-200 bg-white hover:border-yellow-400 dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-yellow-700 dark:text-yellow-400">
              Enviado
            </p>
            <span className="h-3 w-3 rounded-full bg-yellow-400" />
          </div>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{summary.enviado}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'integrado' ? 'all' : 'integrado'))}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'integrado'
              ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/25 dark:border-emerald-500 dark:bg-emerald-950/30'
              : 'border-slate-200 bg-white hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Integrado
            </p>
            <span className="h-3 w-3 rounded-full bg-[#7fcb55]" />
          </div>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{summary.integrado}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'nao_integrado' ? 'all' : 'nao_integrado'))}
          className={`rounded-2xl border p-4 text-left shadow-sm transition ${
            statusFilter === 'nao_integrado'
              ? 'border-red-500 bg-red-50 ring-2 ring-red-500/25 dark:border-red-500 dark:bg-red-950/30'
              : 'border-slate-200 bg-white hover:border-red-400 dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
              Não Integrado
            </p>
            <span className="h-3 w-3 rounded-full bg-red-600" />
          </div>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{summary.naoIntegrado}</p>
        </button>
      </div>

      {/* Erro Banner */}
      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="ml-3 hover:opacity-75">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filtros da Planilha */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por nome, telefone, ministério ou observação..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500 dark:focus:bg-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="mr-1 h-3.5 w-3.5 text-slate-400" />
          {(
            [
              { key: 'all', label: 'Todos' },
              { key: 'pendente', label: `Não Marcado (${summary.pendente})` },
              { key: 'enviado', label: 'Enviado' },
              { key: 'integrado', label: 'Integrado' },
              { key: 'nao_integrado', label: 'Não Integrado' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                statusFilter === item.key
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo da Planilha */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Banner Título da Planilha */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/70">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
              Planilha Voluntários — Integração Outside ({currentMonthLabel})
            </h3>
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Exibindo {filteredRows.length} de {rows.length} registros · Clique nas colunas coloridas para alternar o status
          </span>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-slate-500 dark:text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
            <p className="text-xs font-semibold">Carregando planilha de {currentMonthLabel}...</p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Nenhum registro encontrado em {currentMonthLabel}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {rows.length === 0
                  ? 'Este mês ainda não possui linhas cadastradas. Clique em "Adicionar Pessoa" para iniciar.'
                  : 'Tente limpar os filtros de busca ou status.'}
              </p>
            </div>
            {rows.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Adicionar Primeira Pessoa em {currentMonthLabel}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop / Tablet: Planilha estilo Excel */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-50 text-[11px] font-black uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <th className="w-10 border-r border-slate-200 px-3 py-3 text-center dark:border-slate-700">
                      #
                    </th>
                    <th className="min-w-[180px] border-r border-slate-200 px-3 py-3 dark:border-slate-700">
                      NOME
                    </th>
                    <th className="min-w-[145px] border-r border-slate-200 px-3 py-3 dark:border-slate-700">
                      TELEFONE
                    </th>
                    <th className="min-w-[130px] border-r border-slate-200 px-3 py-3 text-center dark:border-slate-700">
                      MINISTÉRIO
                    </th>
                    <th
                      className={`w-[105px] border-r border-slate-300 px-2 py-3 text-center dark:border-slate-700 ${STATUS_META.enviado.headerClass}`}
                    >
                      ENVIADO
                    </th>
                    <th
                      className={`w-[110px] border-r border-slate-300 px-2 py-3 text-center dark:border-slate-700 ${STATUS_META.integrado.headerClass}`}
                    >
                      INTEGRADO
                    </th>
                    <th
                      className={`w-[135px] border-r border-slate-300 px-2 py-3 text-center dark:border-slate-700 ${STATUS_META.nao_integrado.headerClass}`}
                    >
                      NÃO INTEGRADO
                    </th>
                    <th className="min-w-[280px] border-r border-slate-200 px-3 py-3 dark:border-slate-700">
                      OBSERVAÇÃO
                    </th>
                    <th className="w-24 px-2 py-3 text-center">AÇÕES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredRows.map((row, idx) => {
                    const waUrl = buildWhatsAppUrl(row.phone);
                    const isBusy = savingId === row.id;

                    return (
                      <tr
                        key={row.id}
                        className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="border-r border-slate-200 px-2 py-2.5 text-center font-bold text-slate-400 dark:border-slate-800">
                          {idx + 1}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2.5 font-bold text-slate-900 dark:border-slate-800 dark:text-white">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{row.name}</span>
                            {row.status === 'pendente' && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-black uppercase text-amber-800 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30">
                                Novo
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2.5 whitespace-nowrap dark:border-slate-800">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                              title="Abrir no WhatsApp"
                            >
                              <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              <span>{row.phone}</span>
                              <ExternalLink className="h-3 w-3 opacity-60" />
                            </a>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">{row.phone || '-'}</span>
                          )}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2.5 text-center font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200">
                          {row.ministry && row.ministry !== '-' ? (
                            <span className="inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                              {row.ministry}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        {/* Coluna ENVIADO (Amarelo) */}
                        <td
                          className={`border-r border-slate-200 p-0 text-center dark:border-slate-800 ${
                            row.status === 'enviado'
                              ? STATUS_META.enviado.activeCellClass
                              : 'bg-yellow-50/40 hover:bg-yellow-100/70 dark:bg-yellow-950/10 dark:hover:bg-yellow-900/25'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickStatusChange(row, 'enviado')}
                            className="flex h-full min-h-[42px] w-full items-center justify-center px-2 py-2 transition"
                            title="Marcar como ENVIADO"
                          >
                            {row.status === 'enviado' ? (
                              <span className="text-xs font-black tracking-wide">✓ ENVIADO</span>
                            ) : (
                              <span className="text-[10px] font-semibold text-slate-400 opacity-0 transition hover:opacity-100">
                                Marcar
                              </span>
                            )}
                          </button>
                        </td>

                        {/* Coluna INTEGRADO (Verde) */}
                        <td
                          className={`border-r border-slate-200 p-0 text-center dark:border-slate-800 ${
                            row.status === 'integrado'
                              ? STATUS_META.integrado.activeCellClass
                              : 'bg-emerald-50/40 hover:bg-emerald-100/70 dark:bg-emerald-950/10 dark:hover:bg-emerald-900/25'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickStatusChange(row, 'integrado')}
                            className="flex h-full min-h-[42px] w-full items-center justify-center px-2 py-2 transition"
                            title="Marcar como INTEGRADO"
                          >
                            {row.status === 'integrado' ? (
                              <span className="text-xs font-black tracking-wide">✓ INTEGRADO</span>
                            ) : (
                              <span className="text-[10px] font-semibold text-slate-400 opacity-0 transition hover:opacity-100">
                                Marcar
                              </span>
                            )}
                          </button>
                        </td>

                        {/* Coluna NÃO INTEGRADO (Vermelho) */}
                        <td
                          className={`border-r border-slate-200 p-0 text-center dark:border-slate-800 ${
                            row.status === 'nao_integrado'
                              ? STATUS_META.nao_integrado.activeCellClass
                              : 'bg-red-50/40 hover:bg-red-100/70 dark:bg-red-950/10 dark:hover:bg-red-900/25'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickStatusChange(row, 'nao_integrado')}
                            className="flex h-full min-h-[42px] w-full items-center justify-center px-2 py-2 transition"
                            title="Marcar como NÃO INTEGRADO"
                          >
                            {row.status === 'nao_integrado' ? (
                              <span className="text-xs font-black tracking-wide">✕ NÃO INT.</span>
                            ) : (
                              <span className="text-[10px] font-semibold text-slate-400 opacity-0 transition hover:opacity-100">
                                Marcar
                              </span>
                            )}
                          </button>
                        </td>

                        <td className="border-r border-slate-200 px-3 py-2.5 leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                          {row.observation || <span className="text-slate-400">-</span>}
                        </td>

                        <td className="px-2 py-2 text-center">
                          {confirmDeleteId === row.id ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteRow(row.id)}
                                className="rounded bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-700"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded bg-slate-200 px-1.5 py-1 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                                title="Editar linha"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                title="Remover linha"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile View: Cards Compactos */}
            <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
              {filteredRows.map((row, idx) => {
                const waUrl = buildWhatsAppUrl(row.phone);
                const meta = STATUS_META[row.status];

                return (
                  <div key={row.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-400">#{idx + 1}</p>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">{row.name}</h4>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400"
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                              {row.phone}
                            </a>
                          ) : (
                            <span className="text-slate-500">{row.phone || '-'}</span>
                          )}
                          {row.ministry && row.ministry !== '-' && (
                            <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                              {row.ministry}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                    </div>

                    {row.observation && (
                      <p className="rounded-xl bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                        {row.observation}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1">
                        {(['enviado', 'integrado', 'nao_integrado'] as IntegrationStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={savingId === row.id}
                            onClick={() => handleQuickStatusChange(row, st)}
                            className={`rounded-lg px-2 py-1 text-[10px] font-black transition ${
                              row.status === st
                                ? STATUS_META[st].activeCellClass
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {STATUS_META[st].label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        {confirmDeleteId === row.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-bold text-white"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(row.id)}
                            className="rounded-lg p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal Adicionar / Editar Linha */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {editingRow ? 'Editar Registro na Planilha' : 'Adicionar Pessoa na Planilha'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Mês de Referência
                  </label>
                  <select
                    value={formMonth}
                    onChange={(e) => setFormMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {INTEGRATION_PERIOD_MONTHS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as IntegrationStatus)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="pendente">NÃO MARCADO (Visitante Novo)</option>
                    <option value="enviado">ENVIADO (Amarelo)</option>
                    <option value="integrado">INTEGRADO (Verde)</option>
                    <option value="nao_integrado">NÃO INTEGRADO (Vermelho)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: João Silva"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="(51) 9 9999-9999"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Ministério
                  </label>
                  <input
                    type="text"
                    list="integration-ministries-list"
                    value={formMinistry}
                    onChange={(e) => setFormMinistry(e.target.value)}
                    placeholder="- ou nome do ministério"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <datalist id="integration-ministries-list">
                    <option value="-" />
                    <option value="Hangout" />
                    <option value="Projeção e Brigada" />
                    {OFFICIAL_MINISTRIES.map((m) => (
                      <option key={m.name} value={m.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Observação
                </label>
                <textarea
                  rows={3}
                  value={formObservation}
                  onChange={(e) => setFormObservation(e.target.value)}
                  placeholder="Histórico de contato, interesse, encaminhamento..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {isSubmittingModal && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingRow ? 'Salvar Alterações' : 'Adicionar na Planilha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
