'use client';

import React from 'react';
import { Menu } from 'lucide-react';

interface MobileNavProps {
  onOpenSidebar: () => void;
}

/** Barra inferior do celular: só o botão de menu (☰), que abre todas as abas */
export const MobileNav: React.FC<MobileNavProps> = ({ onOpenSidebar }) => {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 py-1.5 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur-xl transition-colors dark:border-slate-800 dark:bg-[#0B1220]/95 lg:hidden">
      <div className="mx-auto flex max-w-md items-center justify-center">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Abrir menu"
          className="flex flex-col items-center justify-center rounded-xl px-6 py-1 text-slate-600 transition-colors hover:text-slate-900 active:scale-95 dark:text-slate-300 dark:hover:text-white"
        >
          <Menu className="h-6 w-6" />
          <span className="mt-0.5 text-[10px] font-medium">Menu</span>
        </button>
      </div>
    </nav>
  );
};
