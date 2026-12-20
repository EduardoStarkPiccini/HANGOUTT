'use client';

import React from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { HangoutPageKey } from '@/types/hangout';
import { LayoutDashboard, Calendar, ClipboardList, Menu, Users, MapPin } from 'lucide-react';

interface MobileNavProps {
  onOpenSidebar: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ onOpenSidebar }) => {
  const { activeTab, setActiveTab } = useHangout();
  const { profile } = useAuth();
  const isBaseLeader = profile?.role === 'lider_base';
  const isCouncil = profile?.role === 'conselho';
  const isTeamLeader = profile?.role === 'lider_time';
  const isMinistryLeader = profile?.role === 'lider_ministerio';
  const hasFullAccess = isBaseLeader || isCouncil || isMinistryLeader;

  const handleNav = (tab: HangoutPageKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-2 py-1.5 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur-xl transition-colors dark:border-slate-800 dark:bg-[#0B1220]/95 lg:hidden">
      <div className="relative mx-auto flex max-w-md items-center justify-around">
        {/* Início - Acesso total (Pastores, Conselho e Líder de Ministério) */}
        {hasFullAccess && (
          <button
            onClick={() => handleNav('dashboard')}
            className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1 transition-colors ${
              activeTab === 'dashboard' ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span className="mt-0.5 text-[10px] font-medium">Início</span>
          </button>
        )}

        {/* Dados de Cultos */}
        <button
          onClick={() => handleNav('services')}
          className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1 transition-colors ${
            activeTab === 'services' ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Calendar className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-medium">Cultos</span>
        </button>

        {/* Captação de Contatos */}
        <button
          onClick={() => handleNav('visitors')}
          className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1 transition-colors ${
            activeTab === 'visitors' ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <ClipboardList className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-medium">Contatos</span>
        </button>

        {/* iGrupos - Oculto para Voluntários e Líderes de Time */}
        {hasFullAccess && (
          <button
            onClick={() => handleNav('igrupos')}
            className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1 transition-colors ${
              activeTab === 'igrupos' ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <MapPin className="h-5 w-5" />
            <span className="mt-0.5 text-[10px] font-medium">iGrupos</span>
          </button>
        )}

        {/* Voluntários - Líder Base, Conselho, Líder de Time e Líder de Ministério */}
        {(isBaseLeader || isCouncil || isTeamLeader || isMinistryLeader) && (
          <button
            onClick={() => handleNav('volunteers')}
            className={`flex flex-col items-center justify-center rounded-xl px-2.5 py-1 transition-colors ${
              activeTab === 'volunteers' ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Users className="h-5 w-5" />
            <span className="mt-0.5 text-[10px] font-medium">Voluntários</span>
          </button>
        )}

        {/* Menu Geral */}
        <button
          onClick={onOpenSidebar}
          className="flex flex-col items-center justify-center rounded-xl px-2.5 py-1 text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <Menu className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-medium">Mais</span>
        </button>
      </div>
    </nav>
  );
};
