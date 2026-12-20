'use client';

import { servicePresence } from '@/lib/servicePresence';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  GitFork,
  LineChart,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useHangout } from '@/context/HangoutContext';
import { HangoutCloudIcon } from '@/components/ui/HangoutCloudIcon';
import { HangoutPageKey, UserRole } from '@/types/hangout';

type Tile = { key: HangoutPageKey; label: string; icon: React.ElementType; roles: UserRole[] };
type Section = { title: string; tiles: Tile[] };

const FULL: UserRole[] = ['lider_base', 'conselho', 'lider_ministerio'];
const ALL: UserRole[] = [...FULL, 'lider_time', 'volunteer'];

const SECTIONS: Section[] = [
  {
    title: 'Cultos e contatos',
    tiles: [
      { key: 'services', label: 'Cultos', icon: Calendar, roles: ALL },
      { key: 'visitors', label: 'Contatos', icon: UserPlus, roles: ALL },
      { key: 'dashboard', label: 'Resultados', icon: LineChart, roles: FULL },
    ],
  },
  {
    title: 'Pessoas',
    tiles: [
      { key: 'volunteers', label: 'Voluntários', icon: Users, roles: [...FULL, 'lider_time'] },
      { key: 'igrupos', label: 'iGrupos', icon: MapPin, roles: FULL },
      { key: 'leadership_tree', label: 'Liderança', icon: GitFork, roles: FULL },
    ],
  },
  {
    title: 'Gestão',
    tiles: [
      { key: 'integration', label: 'Integração', icon: Sparkles, roles: FULL },
      { key: 'user_admin', label: 'Usuários', icon: ShieldCheck, roles: FULL },
    ],
  },
];

function greetingFor(hour: number): string {
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export const HomeView: React.FC = () => {
  const { profile } = useAuth();
  const { services, setActiveTab } = useHangout();
  const role: UserRole = (profile?.role as UserRole) || 'volunteer';
  const hasFullAccess = FULL.includes(role);

  // Atualiza a saudação se o app ficar aberto (ex: passa de tarde para noite)
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const firstName = (profile?.full_name || '').trim().split(/\s+/)[0] || '';
  const greeting = greetingFor(now.getHours());
  const dateLabel = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabelCap = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);

  // Último culto lançado (até hoje): "dom 13/12: 126 pessoas"
  const lastService = useMemo(() => {
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const past = services.filter((s) => s.service_date && s.service_date <= today);
    if (past.length === 0) return null;
    const lastDate = past.reduce((max, s) => (s.service_date > max ? s.service_date : max), past[0].service_date);
    const sameDay = past.filter((s) => s.service_date === lastDate);
    // A contagem do culto já inclui os visitantes
    const people = sameDay.reduce((acc, s) => acc + servicePresence(s.service_date, s.members_attendance || 0, s.total_visitors || 0), 0);
    const visitors = sameDay.reduce((acc, s) => acc + (s.total_visitors || 0), 0);
    const d = new Date(lastDate + 'T00:00:00');
    const wd = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    const dm = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `${wd} ${dm}: ${people.toLocaleString('pt-BR')} pessoas${visitors > 0 ? ` (${visitors} ${visitors === 1 ? 'visitante' : 'visitantes'})` : ''}`;
  }, [services, now]);

  const go = (key: HangoutPageKey) => {
    setActiveTab(key);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const visibleSections = SECTIONS.map((sec) => ({ ...sec, tiles: sec.tiles.filter((t) => t.roles.includes(role)) })).filter(
    (sec) => sec.tiles.length > 0
  );

  return (
    <div className="-mx-4 -mt-4 pb-24 sm:-mx-6 sm:-mt-6 lg:mx-0 lg:mt-0 lg:pb-8">
      {/* Cabeçalho azul com saudação */}
      <div className="relative bg-gradient-to-b from-[#0B5FD9] to-[#1D4ED8] px-5 pb-16 pt-6 text-white sm:px-8 lg:rounded-3xl">
        <div className="flex items-center gap-3 rounded-2xl border border-white/25 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90">
            <HangoutCloudIcon className="h-5 w-5 text-[#0268A0]" />
          </span>
          <span className="text-sm font-bold">Hangout • Outside</span>
        </div>

        <h1 className="mt-6 text-3xl font-black tracking-tight">
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 text-sm font-medium text-white/90">{dateLabelCap}</p>
      </div>

      <div className="relative -mt-10 space-y-6 px-4 sm:px-8 lg:px-0">
        {/* Cartão de destaque */}
        <button
          type="button"
          onClick={() => go(hasFullAccess ? 'dashboard' : 'services')}
          className="flex w-full items-center gap-4 rounded-3xl bg-white p-4 text-left shadow-lg shadow-slate-900/5 ring-1 ring-slate-100 transition-transform active:scale-[0.98] dark:bg-slate-900 dark:ring-slate-800 lg:mx-auto lg:max-w-3xl"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-white">
            <LineChart className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-slate-900 dark:text-white">{hasFullAccess ? 'Dashboard' : 'Cultos'}</span>
            <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
              {lastService || 'Nenhum culto lançado ainda'}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
        </button>

        {/* Atalhos por seção */}
        {visibleSections.map((sec) => (
          <section key={sec.title} className="lg:mx-auto lg:max-w-3xl">
            <h2 className="mb-3 px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{sec.title}</h2>
            <div className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6">
              {sec.tiles.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => go(t.key)}
                    className="group flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 transition-colors group-hover:bg-blue-50 dark:bg-slate-900 dark:ring-slate-800 dark:group-hover:bg-slate-800">
                      <Icon className="h-6 w-6 text-[#1D4ED8] dark:text-blue-400" strokeWidth={1.8} />
                    </span>
                    <span className="text-center text-xs font-medium text-slate-600 dark:text-slate-300">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
