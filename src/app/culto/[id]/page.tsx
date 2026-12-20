'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Service } from '@/types/hangout';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { 
  Flame, 
  Calendar, 
  Clock, 
  Users, 
  UserPlus, 
  HeartHandshake, 
  Sparkles, 
  Droplets, 
  CheckCircle2, 
  Building2, 
  AlertTriangle,
  Layers,
  FileText,
  Share2,
  Check
} from 'lucide-react';

const OFFICIAL_MINISTRIES = [
  { name: 'Hangout', desc: 'Recepção & Acolhimento', color: '#2563EB' },
  { name: 'Staff', desc: 'Fluxo & Apoio', color: '#1D4ED8' },
  { name: 'Projeção', desc: 'Telas & Letras', color: '#4338CA' },
  { name: 'Stories', desc: 'Mídias em Tempo Real', color: '#7C3AED' },
  { name: 'Fotos', desc: 'Fotografia Oficial', color: '#6D28D9' },
  { name: 'Infra', desc: 'Estrutura & Montagem', color: '#0F766E' },
  { name: 'Gestão', desc: 'Métricas & Suporte', color: '#0369A1' },
  { name: 'Profético', desc: 'Intercessão & Oração', color: '#B45309' },
  { name: 'Músicos', desc: 'Banda & Instrumentos', color: '#BE185D' },
];

function SharedServiceContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const serviceId = params?.id as string;
  const token = searchParams.get('token') || undefined;

  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRevoked, setIsRevoked] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadService() {
      try {
        setLoading(true);
        setErrorMsg(null);
        setIsRevoked(false);

        const queryParams = new URLSearchParams();
        if (serviceId) queryParams.set('id', serviceId);
        if (token) queryParams.set('token', token);

        const res = await fetch(`/api/shared/service?${queryParams.toString()}`);
        const data = await res.json();

        if (!res.ok) {
          if (data.revoked || res.status === 403) {
            setIsRevoked(true);
          }
          setErrorMsg(data.error || 'Não foi possível carregar os dados deste culto.');
          return;
        }

        setService(data.service);
      } catch (err: any) {
        setErrorMsg('Erro de conexão ao carregar o culto.');
      } finally {
        setLoading(false);
      }
    }

    if (serviceId) {
      loadService();
    }
  }, [serviceId, token]);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] text-slate-900 dark:bg-[#071324] dark:text-white p-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 shadow-xl shadow-blue-600/40">
          <Flame className="h-8 w-8 text-white animate-pulse" />
        </div>
        <p className="mt-4 text-xs font-bold text-blue-600 dark:text-blue-300">Carregando dados do culto...</p>
      </div>
    );
  }

  if (isRevoked || errorMsg || !service) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-[#071324] dark:text-white">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 text-center shadow-2xl dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-500 border border-rose-500/30 dark:text-rose-400">
            <AlertTriangle className="h-7 w-7" />
          </div>

          <h2 className="mt-4 text-xl font-black text-slate-900 dark:text-white">
            {isRevoked ? 'Link Desativado' : 'Culto Não Encontrado'}
          </h2>

          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isRevoked 
              ? 'Este link foi revogado ou desativado pela liderança do Hangout. Para consultar os dados atualizados, solicite um novo link à coordenação.'
              : (errorMsg || 'Não foi possível encontrar os dados para este link compartilhado.')}
          </p>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-400">
            Outside & Ivales • Ministério Hangout
          </div>
        </div>
      </div>
    );
  }

  const breakdown = (service.ministry_breakdown || {}) as Record<string, { count: number; names: string }>;
  const breakdownSum = Object.entries(breakdown).reduce((acc, [key, m]) => {
    if (key === 'Ministração') return acc;
    return acc + (Number(m?.count) || 0);
  }, 0);
  const hasPreacher = Boolean(service.preacher_name && service.preacher_name.trim());
  const totalVol = breakdownSum > 0
    ? Math.max(service.volunteers_served_count || 0, breakdownSum + (hasPreacher ? 1 : 0))
    : (service.volunteers_served_count || (hasPreacher ? 1 : 0));

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#070B14] dark:text-slate-100 selection:bg-blue-600 selection:text-white transition-colors">
      {/* Top Header Barra */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-[#0B1220]/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-600/30">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs font-black tracking-wider text-slate-900 dark:text-white block leading-tight">
                HANGOUT
              </span>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold block leading-tight">
                Relatório Oficial de Culto
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-95 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-400">Link Copiado!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Compartilhar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Banner de Identificação do Culto */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0A192F] via-[#1E3A8A] to-[#2563EB] p-6 text-white shadow-xl shadow-blue-900/10 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur-md flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-blue-300" />
              <span>{new Date(service.service_date).toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
            </span>

            {service.serving_team && (
              <span className="rounded-full bg-amber-500/80 px-2.5 py-1 text-xs font-black text-white flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" />
                <span>Escala: {service.serving_team}</span>
              </span>
            )}
          </div>

          <h1 className="mt-4 text-2xl sm:text-3xl font-black tracking-tight text-white">
            {service.service_name}
          </h1>

          <p className="mt-2 text-xs sm:text-sm text-blue-100/90 flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-300" />
            <span>Horário de Início: <strong>{service.service_time}</strong></span>
            <span>•</span>
            <span>Outside & Ivales</span>
          </p>
        </div>

        {/* 6 Indicadores Principais do Culto */}
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Indicadores do Culto
          </h2>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {/* 1. Membros Presentes */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-[11px] font-bold uppercase">Membros</span>
                <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
                {(service.members_attendance ?? service.total_attendance ?? 0).toLocaleString('pt-BR')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">Membros presentes</p>
            </div>

            {/* 2. Visitantes */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-blue-600 dark:text-blue-400">
                <span className="text-[11px] font-bold uppercase">Visitas</span>
                <UserPlus className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-black text-blue-600 dark:text-blue-400">
                {service.total_visitors.toLocaleString('pt-BR')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">Novos contatos</p>
            </div>

            {/* 3. Aceitaram Jesus */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                <span className="text-[11px] font-bold uppercase">Jesus</span>
                <HeartHandshake className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-black text-rose-600 dark:text-rose-400">
                {service.decisions_jesus.toLocaleString('pt-BR')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">Decisão por Cristo</p>
            </div>

            {/* 4. Reconciliação */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-purple-600 dark:text-purple-400">
                <span className="text-[11px] font-bold uppercase">Reconciliação</span>
                <Sparkles className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-black text-purple-600 dark:text-purple-400">
                {service.reconciliations.toLocaleString('pt-BR')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">Retorno aos caminhos</p>
            </div>

            {/* 5. Batismos */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-cyan-600 dark:text-cyan-400">
                <span className="text-[11px] font-bold uppercase">Batismos</span>
                <Droplets className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-black text-cyan-600 dark:text-cyan-400">
                {service.baptism_decisions.toLocaleString('pt-BR')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">Decisão por batismo</p>
            </div>

            {/* 6. Voluntários Servindo */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                <span className="text-[11px] font-bold uppercase">Serviram</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {totalVol.toLocaleString('pt-BR')}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">Voluntários escalados</p>
            </div>
          </div>
        </div>

        {/* Detalhamento por Ministério */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Voluntários por Ministério</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Equipe escalada e atuante nos 9 ministérios oficiais neste culto
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-black text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
              {totalVol} servindo
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {OFFICIAL_MINISTRIES.map((min) => {
              const data = breakdown[min.name] || { count: 0, names: '' };
              const count = Number(data.count) || 0;
              const hasServed = count > 0;

              return (
                <div 
                  key={min.name}
                  className={`rounded-2xl border p-3.5 transition-all ${
                    hasServed 
                      ? 'border-blue-200 bg-blue-50/30 dark:border-blue-500/40 dark:bg-blue-500/10' 
                      : 'border-slate-100 bg-slate-50/50 opacity-60 dark:border-slate-800 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">{min.name}</span>
                    <span 
                      className="rounded-full px-2 py-0.5 text-[10px] font-black text-white"
                      style={{ backgroundColor: min.color }}
                    >
                      {count}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-0.5">{min.desc}</span>

                  {data.names ? (
                    <div className="mt-2 border-t border-slate-200/60 dark:border-slate-700 pt-1.5 text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                      <span className="text-[9px] uppercase font-bold text-slate-400 block">Escalados:</span>
                      <p className="line-clamp-2 leading-snug">{data.names}</p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Observações do Culto */}
        {service.notes && (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2">
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Observações & Destaques do Culto</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 whitespace-pre-wrap">
              {service.notes}
            </p>
          </div>
        )}

        {/* Rodapé Informativo */}
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-[11px] text-slate-400">
          Relatório oficial compartilhado pelo <strong>Hangout Dashboard</strong>. Este link restrito dá acesso exclusivamente aos dados deste culto.
        </div>
      </main>
    </div>
  );
}

export default function SharedServicePage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#071324] text-white p-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 shadow-xl shadow-blue-600/40">
            <Flame className="h-8 w-8 text-white animate-pulse" />
          </div>
          <p className="mt-4 text-xs font-bold text-blue-300">Carregando dados do culto...</p>
        </div>
      }
    >
      <SharedServiceContent />
    </React.Suspense>
  );
}

