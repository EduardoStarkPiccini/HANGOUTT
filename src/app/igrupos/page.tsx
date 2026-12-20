'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AuthProvider } from '@/context/AuthContext';
import { IGroupsView } from '@/components/views/IGroupsView';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { UserProfile } from '@/types/hangout';

export default function PublicIGroupsPortalPage() {
  // Chave secreta do link oficial (/igrupos?k=...)
  const [portalKey, setPortalKey] = useState<string | null>(null);
  useEffect(() => {
    setPortalKey(new URLSearchParams(window.location.search).get('k') || '');
  }, []);

  const guestProfile: UserProfile = useMemo(
    () => ({
      id: 'igrupos-portal',
      full_name: 'Liderança iGrupos',
      email: 'igrupos@hangout.local',
      role: 'volunteer',
      team: 'iGrupos',
      status: 'approved',
      is_active: true,
      created_at: new Date().toISOString(),
    }),
    []
  );

  return (
    <AuthProvider customProfile={guestProfile}>
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#070B14] dark:text-slate-100 flex flex-col transition-colors">
        {/* Top Header exclusivo de iGrupos */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3 sm:px-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1220]/95">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <img
                src="/hangout-logo.jpg"
                alt="Hangout Logo"
                className="h-10 w-10 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm"
              />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm text-slate-900 dark:text-white">HANGOUT</span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                    Portal iGrupos
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Preenchimento exclusivo de iGrupos por cidade, líderes e bairro
                </p>
              </div>
            </div>

            <ThemeToggle />
          </div>
        </header>

        {/* Área exclusiva de iGrupos */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {portalKey === null ? null : portalKey ? (
            <IGroupsView isPublicLink portalKey={portalKey} />
          ) : (
            <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Link incompleto</h2>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Este endereço precisa do link oficial dos iGrupos. Peça o link atualizado para a liderança do Hangout.
              </p>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-400">
          Outside & Ivales • Ministério Hangout — Link Exclusivo de iGrupos
        </footer>
      </div>
    </AuthProvider>
  );
}
