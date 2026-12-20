'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { AuthProvider } from '@/context/AuthContext';
import { HangoutProvider } from '@/context/HangoutContext';
import { ServicesView } from '@/components/views/ServicesView';
import { VisitorsView } from '@/components/views/VisitorsView';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { UserProfile } from '@/types/hangout';
import { 
  Flame, 
  Calendar, 
  ClipboardList, 
  LogOut, 
  User, 
  ArrowRight, 
  AlertCircle,
  CheckCircle2,
  Layers
} from 'lucide-react';

const TEAMS_LIST = ['Time 1', 'Time 2', 'Time 3', 'Time 4'] as const;
type TeamOption = typeof TEAMS_LIST[number];

export default function VolunteerPortalPage() {
  const [volunteerName, setVolunteerName] = useState<string>('');
  const [volunteerTeam, setVolunteerTeam] = useState<TeamOption>('Time 1');
  const [hasEntered, setHasEntered] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  
  // Formulário de identificação inicial
  const [inputName, setInputName] = useState('');
  const [inputTeam, setInputTeam] = useState<TeamOption>('Time 1');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Aba ativa: Dados de Cultos ou Ficha do Visitante
  const [activeTab, setActiveTab] = useState<'services' | 'visitors'>('services');

  // Inicialização a partir do localStorage
  useEffect(() => {
    try {
      const savedName = localStorage.getItem('hangout_volunteer_name');
      const savedTeam = localStorage.getItem('hangout_volunteer_team') as TeamOption | null;

      if (savedName && savedName.trim()) {
        setVolunteerName(savedName.trim());
        if (savedTeam && TEAMS_LIST.includes(savedTeam)) {
          setVolunteerTeam(savedTeam);
        }
        setHasEntered(true);
      }
    } catch (e) {
      console.warn('Erro ao ler localStorage do voluntário:', e);
    } finally {
      setIsInitializing(false);
    }
  }, []);

  const handleEnterPortal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = inputName.trim();

    if (!cleanName) {
      setErrorMsg('Por favor, informe seu nome e sobrenome.');
      return;
    }

    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length < 2) {
      setErrorMsg('Por favor, digite seu nome e sobrenome (ex: Lucas Silva).');
      return;
    }

    try {
      localStorage.setItem('hangout_volunteer_name', cleanName);
      localStorage.setItem('hangout_volunteer_team', inputTeam);
    } catch (e) {
      console.warn('Erro ao salvar no localStorage:', e);
    }

    setVolunteerName(cleanName);
    setVolunteerTeam(inputTeam);
    setHasEntered(true);
    setErrorMsg(null);
  };

  const handleSwitchUser = () => {
    try {
      localStorage.removeItem('hangout_volunteer_name');
      localStorage.removeItem('hangout_volunteer_team');
    } catch (e) {
      console.warn('Erro ao limpar localStorage:', e);
    }
    setVolunteerName('');
    setInputName('');
    setHasEntered(false);
  };

  const volunteerProfile: UserProfile = useMemo(() => {
    const slug = (volunteerName || 'voluntario').toLowerCase().replace(/[^a-z0-9]/g, '-');
    return {
      id: `vol-${slug}`,
      full_name: volunteerName || 'Voluntário',
      email: `${slug}@voluntario.hangout`,
      role: 'volunteer',
      team: volunteerTeam,
      status: 'approved',
      is_active: true,
      created_at: new Date().toISOString()
    };
  }, [volunteerName, volunteerTeam]);

  if (isInitializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 text-slate-900 dark:bg-[#071324] dark:text-white">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 shadow-xl shadow-blue-600/40">
          <Flame className="h-8 w-8 text-white animate-pulse" />
        </div>
        <p className="mt-4 text-xs font-bold text-blue-600 dark:text-blue-300">Carregando Portal do Voluntário...</p>
      </div>
    );
  }

  // Se o voluntário ainda não colocou seu nome e sobrenome
  if (!hasEntered) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-[#071324] dark:text-white selection:bg-blue-600 selection:text-white transition-colors">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-md">
          {/* Brand */}
          <div className="text-center mb-6">
            <img
              src="/hangout-logo.jpg"
              alt="Hangout Logo"
              className="h-16 w-16 rounded-2xl object-cover border border-white shadow-xl shadow-blue-500/20 mb-3 mx-auto dark:border-white/20"
            />
            <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 border border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/30">
              Acesso Exclusivo para Voluntários
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
              Portal do Voluntário
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Outside & Ivales • Ministério Hangout
            </p>
          </div>

          {/* Card */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-xl">
            <div className="mb-5 text-center">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Identifique-se para Servir</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Coloque apenas o seu <strong className="text-blue-600 dark:text-blue-400">nome e sobrenome</strong> para acessar os cultos e fichas do seu time.
              </p>
            </div>

            {errorMsg && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleEnterPortal} className="space-y-4">
              {/* Nome Completo */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Nome e Sobrenome *</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex: Lucas Silva"
                  value={inputName}
                  onChange={(e) => {
                    setInputName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              {/* Seleção do Time */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                  <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Selecione seu Time *</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {TEAMS_LIST.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setInputTeam(t)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition-all ${
                        inputTeam === t
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 border border-blue-400'
                          : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-white/5 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>{t}</span>
                      {inputTeam === t && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-xs font-bold text-white shadow-lg shadow-blue-600/40 hover:bg-blue-700 transition-all active:scale-95"
              >
                <span>Acessar Portal</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-white/10 text-center text-[11px] text-slate-500 dark:text-slate-400">
              Acesso exclusivo para preenchimento de cultos e captação de contatos.
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Quando o voluntário já se identificou
  return (
    <AuthProvider customProfile={volunteerProfile}>
      <HangoutProvider>
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#070B14] dark:text-slate-100 flex flex-col transition-colors">
          {/* Top Header do Voluntário */}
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
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                      Voluntário
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {volunteerTeam}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Olá, <strong className="text-slate-800 dark:text-slate-200">{volunteerName}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <ThemeToggle />

                <button
                  onClick={handleSwitchUser}
                  title="Trocar voluntário"
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 active:scale-95 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Trocar Nome</span>
                </button>
              </div>
            </div>

            {/* Abas Exclusivas do Voluntário: Dados do Culto e Ficha de Visitantes */}
            <div className="mx-auto max-w-7xl mt-3 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-2 overflow-x-auto">
              <button
                onClick={() => setActiveTab('services')}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shrink-0 ${
                  activeTab === 'services'
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Calendar className="h-4 w-4" />
                <span>Dados de Cultos</span>
              </button>

              <button
                onClick={() => setActiveTab('visitors')}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all shrink-0 ${
                  activeTab === 'visitors'
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                <span>Captação de Contatos</span>
              </button>
            </div>
          </header>

          {/* Área de Conteúdo */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {activeTab === 'services' && <ServicesView isVolunteerPortal />}
            {activeTab === 'visitors' && <VisitorsView isVolunteerPortal />}
          </main>

          {/* Footer Restrito */}
          <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-400">
            Outside & Ivales • Ministério Hangout — Acesso Exclusivo para Voluntários ({volunteerTeam})
          </footer>
        </div>
      </HangoutProvider>
    </AuthProvider>
  );
}
