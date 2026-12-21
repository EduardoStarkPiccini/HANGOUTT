'use client';

import React from 'react';
import { Home, Menu } from 'lucide-react';
import { useHangout } from '@/context/HangoutContext';

interface MobileNavProps {
  onOpenSidebar: () => void;
}

/** Barra inferior do celular: só Início e o botão de menu (☰) */
export const MobileNav: React.FC<MobileNavProps> = ({ onOpenSidebar }) => {
  const { activeTab, setActiveTab } = useHangout();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 py-1.5 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur-xl transition-colors dark:border-slate-800 dark:bg-[#0B1220]/95 lg:hidden">
      <div className="mx-auto flex max-w-xs items-center justify-around">
        <button
          type="button"
          onClick={() => {
            setActiveTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center rounded-xl px-6 py-1 transition-colors active:scale-95 ${
            activeTab === 'home'
              ? 'font-bold text-blue-600 dark:text-blue-400'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Home className="h-6 w-6" />
          <span className="mt-0.5 text-[10px] font-medium">Início</span>
        </button>

        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Abrir menu"
          className="flex flex-col items-center justify-center rounded-xl px-6 py-1 text-slate-500 transition-colors hover:text-slate-800 active:scale-95 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <Menu className="h-6 w-6" />
          <span className="mt-0.5 text-[10px] font-medium">Menu</span>
        </button>
      </div>
    </nav>
  );
};
