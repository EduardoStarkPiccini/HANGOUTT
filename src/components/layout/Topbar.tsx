'use client';

import React from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { HangoutPageKey } from '@/types/hangout';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Menu, RefreshCw, Sparkles, ClipboardList, LogOut } from 'lucide-react';

interface TopbarProps {
  onOpenSidebar: () => void;
  onOpenNewService?: () => void;
  onOpenVisitorCard?: () => void;
}

const PAGE_TITLES: Partial<Record<HangoutPageKey, { title: string; subtitle: string }>> = {
  home: { title: 'Início', subtitle: 'Atalhos do Hangout' },
  dashboard: { title: 'Dashboard Geral', subtitle: 'Métricas oficiais de cultos, presenças, decisões e crescimento mensal' },
  services: { title: 'Dados de Cultos', subtitle: 'Registros por data: membros, visitantes, decisões e voluntários escalados' },
  schedules: { title: 'Escalas de Voluntários', subtitle: 'Organização de escalas por culto, ministérios e equipes' },
  volunteers: { title: 'Voluntários', subtitle: 'Cadastro de voluntários e vinculação aos ministérios' },
  visitors: { title: 'Captação de Contatos', subtitle: 'Registro de visitantes, decisões por Jesus, batismos e reconciliações' },
  igrupos: { title: 'iGrupos', subtitle: 'Fichas de iGrupos separadas por cidade, líderes e bairro' },
  leadership_tree: { title: 'Estrutura de Liderança', subtitle: 'Árvore em 3 níveis: Pastores, Conselho e Ministérios' },
  integration: { title: 'Integração Hangout', subtitle: 'Jornada do visitante e consolidação' },
  user_admin: { title: 'Painel de Liderança', subtitle: 'Gerenciamento completo de acessos e ministérios' },
  visitor_card: { title: 'Captação de Contatos', subtitle: 'Acolhimento e registro rápido de contatos no culto' },
  ministries: { title: '9 Ministérios Oficiais', subtitle: 'Gestão de ministérios' },
  reports: { title: 'Relatórios', subtitle: 'Relatórios' },
  approvals: { title: 'Aprovações', subtitle: 'Aprovações' },
};

export const Topbar: React.FC<TopbarProps> = ({ 
  onOpenSidebar,
  onOpenNewService,
  onOpenVisitorCard
}) => {
  const { activeTab, refreshData, loading } = useHangout();
  const { profile, signOut } = useAuth();
  const current = PAGE_TITLES[activeTab] || PAGE_TITLES.dashboard!;

  const roleBadgeLabel = 
    profile?.role === 'lider_base' 
      ? 'Pastores' 
      : profile?.role === 'conselho'
      ? 'Conselho'
      : profile?.role === 'lider_time' 
      ? `Líder: ${profile?.team || 'Time'}` 
      : profile?.role === 'lider_ministerio'
      ? `Líder: ${profile?.ministry || 'Ministério'}`
      : `Voluntário: ${profile?.team || 'Time'}`;

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-md transition-colors dark:border-slate-800 dark:bg-[#0B1220]/95 sm:px-6 lg:px-8">
      {/* Lado Esquerdo */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenSidebar}
          aria-label="Abrir menu lateral"
          className="rounded-xl border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <img
          src="/hangout-logo.jpg"
          alt="Hangout"
          className="h-9 w-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 lg:hidden"
        />

        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-[#0A192F] dark:text-white sm:text-xl">
              {current.title}
            </h1>
            <span className="hidden rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 sm:inline-flex">
              {roleBadgeLabel}
            </span>
          </div>
          <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
            {current.subtitle}
          </p>
        </div>
      </div>

      {/* Lado Direito */}
      <div className="flex items-center gap-2">
        <ThemeToggle />

        <button
          onClick={() => refreshData()}
          disabled={loading}
          title="Recarregar dados do banco"
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
          <span className="hidden sm:inline">Atualizar</span>
        </button>

        {onOpenVisitorCard && (
          <button
            onClick={onOpenVisitorCard}
            className="flex items-center gap-1.5 rounded-xl border border-blue-600/20 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition-all hover:bg-blue-100 active:scale-95 dark:border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300 dark:hover:bg-blue-500/30"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ficha de Visitante</span>
            <span className="sm:hidden">Ficha</span>
          </button>
        )}

        {onOpenNewService && (
          <button
            onClick={onOpenNewService}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/30 transition-all hover:bg-blue-700 active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lançar Culto</span>
            <span className="sm:hidden">Culto</span>
          </button>
        )}

        <button
          onClick={() => signOut()}
          title="Sair do sistema"
          className="flex items-center gap-1 rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
