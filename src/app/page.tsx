'use client';

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { HangoutProvider, useHangout } from '@/context/HangoutContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { MobileNav } from '@/components/layout/MobileNav';
import { LoginView } from '@/components/auth/LoginView';
import { HangoutPageKey } from '@/types/hangout';

// Views Oficiais
import { DashboardView } from '@/components/views/DashboardView';
import { HomeView } from '@/components/views/HomeView';
import { ServicesView } from '@/components/views/ServicesView';
import { VisitorsView } from '@/components/views/VisitorsView';
import { VolunteersView } from '@/components/views/VolunteersView';
import { IntegrationView } from '@/components/views/IntegrationView';
import { UserAdminView } from '@/components/views/UserAdminView';
import { IGroupsView } from '@/components/views/IGroupsView';
import { LeadershipTreeView } from '@/components/views/LeadershipTreeView';

import { Flame, Loader2 } from 'lucide-react';

function DashboardContent() {
  const { activeTab, setActiveTab } = useHangout();
  const { session, user, profile, isLoading, isPendingApproval } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Regras estritas de rotas por perfil de usuário
  useEffect(() => {
    if (!profile) return;

    if (profile.role === 'volunteer') {
      const allowedTabs: HangoutPageKey[] = ['home', 'services', 'visitors', 'visitor_card'];
      if (!allowedTabs.includes(activeTab)) {
        setActiveTab('home');
      }
    } else if (profile.role === 'lider_time') {
      const allowedTabs: HangoutPageKey[] = ['home', 'services', 'visitors', 'visitor_card', 'volunteers', 'ministries'];
      if (!allowedTabs.includes(activeTab)) {
        setActiveTab('home');
      }
    }
  }, [profile, activeTab, setActiveTab]);

  // 1. Tela de Carregamento
  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] text-slate-900 dark:bg-[#071324] dark:text-white">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 shadow-xl shadow-blue-600/40">
          <Flame className="h-8 w-8 text-white animate-pulse" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Carregando Hangout Dashboard...</span>
        </div>
      </div>
    );
  }

  // 2. Não autenticado ou Aguardando Aprovação
  if (!session || !user || isPendingApproval) {
    return <LoginView />;
  }

  // 3. Autenticado e Aprovado -> Painel Principal
  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900 transition-colors dark:bg-[#070B14] dark:text-slate-100">
      {/* Sidebar Desktop e Mobile */}
      <Sidebar 
        isOpen={isSidebarOpen} 
        onClose={() => setIsSidebarOpen(false)} 
      />

      {/* Área Principal de Conteúdo */}
      <div className="flex flex-1 flex-col min-w-0">
        <Topbar 
          onOpenSidebar={() => setIsSidebarOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'home' && <HomeView />}
          {activeTab === 'dashboard' && (profile?.role === 'lider_base' || profile?.role === 'conselho' || profile?.role === 'lider_ministerio') && <DashboardView />}
          {activeTab === 'services' && <ServicesView />}
          {(activeTab === 'visitors' || activeTab === 'visitor_card') && <VisitorsView />}
          {activeTab === 'igrupos' && profile?.role !== 'lider_time' && profile?.role !== 'volunteer' && <IGroupsView />}
          {(activeTab === 'volunteers' || activeTab === 'ministries') && (profile?.role === 'lider_base' || profile?.role === 'conselho' || profile?.role === 'lider_time' || profile?.role === 'lider_ministerio') && <VolunteersView />}
          {activeTab === 'leadership_tree' && (profile?.role === 'lider_base' || profile?.role === 'conselho' || profile?.role === 'lider_ministerio') && <LeadershipTreeView />}
          {activeTab === 'integration' && (profile?.role === 'lider_base' || profile?.role === 'conselho' || profile?.role === 'lider_ministerio') && <IntegrationView />}
          {activeTab === 'user_admin' && (profile?.role === 'lider_base' || profile?.role === 'conselho' || profile?.role === 'lider_ministerio') && <UserAdminView />}
        </main>

        {/* Navegação Mobile Inferior com Ficha Central */}
        <MobileNav 
          onOpenSidebar={() => setIsSidebarOpen(true)}
        />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <AuthProvider>
      <HangoutProvider>
        <DashboardContent />
      </HangoutProvider>
    </AuthProvider>
  );
}
