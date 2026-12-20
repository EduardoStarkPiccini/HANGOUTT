'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { UserRole } from '@/types/hangout';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import { useLeadershipMinistries } from '@/lib/useLeadershipMinistries';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { 
  Lock, 
  User, 
  ShieldCheck, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  ArrowRight, 
  LogOut, 
  RefreshCw,
  Layers,
  Building2
} from 'lucide-react';

const TEAMS = ['Time 1', 'Time 2', 'Time 3', 'Time 4'];

export const LoginView: React.FC = () => {
  const { signIn, signUpUser, isPendingApproval, profile, signOut } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [identifier, setIdentifier] = useState(''); // Nome completo
  const [password, setPassword] = useState('');
  
  // Signup State
  const [fullName, setFullName] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [role, setRole] = useState<UserRole>('lider_time');
  const [team, setTeam] = useState<string>('Time 1');
  const [selectedMinistries, setSelectedMinistries] = useState<string[]>([OFFICIAL_MINISTRIES[0].name]);
  const ministryOptions = useLeadershipMinistries();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const toggleSignupMinistry = (name: string) => {
    setSelectedMinistries((prev) => {
      if (prev.includes(name)) {
        return prev.length > 1 ? prev.filter((m) => m !== name) : prev;
      }
      return [...prev, name];
    });
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await signIn(identifier, password);
      if (res.error) {
        setErrorMsg(res.error);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao realizar login.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (role === 'lider_ministerio' && selectedMinistries.length === 0) {
      setErrorMsg('Selecione pelo menos um ministério.');
      return;
    }

    setLoading(true);

    try {
      const chosenTeam =
        role === 'lider_ministerio'
          ? 'Geral'
          : role === 'conselho'
          ? 'Conselho'
          : team;
      const chosenMinistry = role === 'lider_ministerio' ? selectedMinistries.join(', ') : undefined;

      const res = await signUpUser(fullName, signupPassword, role, chosenTeam, undefined, chosenMinistry);
      
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg(res.message || 'Cadastro realizado com sucesso!');
        if (res.status === 'approved') {
          // Entra automaticamente
        } else {
          setMode('signin');
          setIdentifier(fullName);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao cadastrar usuário.');
    } finally {
      setLoading(false);
    }
  };

  // Se o usuário logou mas sua conta ainda aguarda aprovação pelo Líder Base
  if (isPendingApproval) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-slate-100 p-4 sm:p-6 text-slate-900 dark:bg-[#071324] dark:text-white selection:bg-blue-600 selection:text-white">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-xl">
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-500 border border-amber-500/30 shadow-lg shadow-amber-500/20 dark:text-amber-400">
              <Clock className="h-8 w-8 animate-pulse" />
            </div>

            <span className="mt-4 inline-block rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-700 border border-amber-500/30 dark:text-amber-300">
              Aguardando Aprovação
            </span>

            <h2 className="mt-3 text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              Conta em Análise
            </h2>

            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Olá, <strong className="text-slate-900 dark:text-white font-bold">{profile?.full_name || 'Membro'}</strong>. O seu cadastro como{' '}
              <strong className="text-amber-700 dark:text-amber-300">
                {profile?.role === 'lider_base'
                  ? 'Pastores'
                  : profile?.role === 'conselho'
                  ? 'Conselho'
                  : profile?.role === 'lider_time' 
                  ? `Líder de Time (${profile?.team || 'Time'})`
                  : profile?.role === 'lider_ministerio'
                  ? `Líder de Ministério (${profile?.ministry || 'Ministério'})`
                  : `Voluntário (${profile?.team || 'Time'})`}
              </strong>{' '}
              foi enviado e está aguardando aprovação dos Pastores.
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center dark:border-white/10 dark:bg-white/5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              A aprovação é feita uma única vez. Assim que os Pastores autorizarem, seu acesso ficará liberado permanentemente.
            </p>
          </div>

          <div className="mt-6 space-y-3">
            <button
              onClick={() => window.location.reload()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-xs font-bold text-white shadow-lg shadow-blue-600/30 transition-all hover:bg-blue-700 active:scale-95"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Verificar Aprovação Agora</span>
            </button>

            <button
              onClick={() => signOut()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-transparent py-3 text-xs font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair / Entrar com Outro Nome</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-100 p-4 sm:p-6 text-slate-900 dark:bg-[#071324] dark:text-white selection:bg-blue-600 selection:text-white">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        {/* Identidade Visual Superior */}
        <div className="text-center mb-6">
          <img
            src="/hangout-logo.jpg"
            alt="Hangout Logo"
            className="h-20 w-20 rounded-3xl object-cover border-2 border-white shadow-2xl shadow-blue-500/20 mb-3 mx-auto dark:border-white/20"
          />
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
            HANGOUT
          </h1>
          <p className="text-xs text-blue-600 dark:text-blue-300 font-medium mt-0.5">
            Outside & Ivales • Gestão de Cultos & Vidas
          </p>
        </div>

        {/* Card Principal */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-xl">
          {/* Alternador Entrar / Cadastrar */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 mb-5 border border-slate-200 dark:bg-black/40 dark:border-white/10">
            <button
              type="button"
              onClick={() => { setMode('signin'); setErrorMsg(null); setSuccessMsg(null); }}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                mode === 'signin' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setErrorMsg(null); setSuccessMsg(null); }}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                mode === 'signup' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Cadastrar-se
            </button>
          </div>

          {/* Mensagens de Feedback */}
          {errorMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Formulário: ENTRAR */}
          {mode === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Nome Completo</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Seu nome completo"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500 dark:focus:bg-black/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Senha</span>
                </label>
                <input
                  type="password"
                  required
                  placeholder="Sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500 dark:focus:bg-black/60"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-xs font-bold text-white shadow-lg shadow-blue-600/40 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50"
              >
                {loading ? 'Entrando...' : 'Entrar no Sistema'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            /* Formulário: CADASTRAR-SE */
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Nome Completo</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Seu nome completo"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500 dark:focus:bg-black/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Senha</span>
                </label>
                <input
                  type="password"
                  required
                  placeholder="Crie sua senha de acesso"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500 dark:focus:bg-black/60"
                />
              </div>

              {/* Seletor de Perfil (Líder de Ministério, Conselho e Líder de Time) */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Escolha o seu Perfil de Cadastro *</span>
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {/* 1. Líder de Ministério */}
                  <button
                    type="button"
                    onClick={() => setRole('lider_ministerio')}
                    className={`rounded-2xl p-3 text-xs font-bold transition-all text-left flex items-start gap-2.5 ${
                      role === 'lider_ministerio'
                        ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/10'
                    }`}
                  >
                    <Building2 className={`h-4 w-4 shrink-0 mt-0.5 ${role === 'lider_ministerio' ? 'text-blue-100' : 'text-indigo-500 dark:text-indigo-400'}`} />
                    <div>
                      <span className="block font-black">1. Líder de Ministério</span>
                      <span className={`block text-[10px] font-normal ${role === 'lider_ministerio' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>Voluntários do Ministério e Cultos</span>
                    </div>
                  </button>

                  {/* 2. Conselho */}
                  <button
                    type="button"
                    onClick={() => setRole('conselho')}
                    className={`rounded-2xl p-3 text-xs font-bold transition-all text-left flex items-start gap-2.5 ${
                      role === 'conselho'
                        ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/10'
                    }`}
                  >
                    <ShieldCheck className={`h-4 w-4 shrink-0 mt-0.5 ${role === 'conselho' ? 'text-purple-100' : 'text-purple-500 dark:text-purple-400'}`} />
                    <div>
                      <span className="block font-black">2. Conselho</span>
                      <span className={`block text-[10px] font-normal ${role === 'conselho' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>Acompanhamento de Ministérios, Voluntários, iGrupos e Cultos</span>
                    </div>
                  </button>

                  {/* 3. Líder de Time */}
                  <button
                    type="button"
                    onClick={() => setRole('lider_time')}
                    className={`rounded-2xl p-3 text-xs font-bold transition-all text-left flex items-start gap-2.5 ${
                      role === 'lider_time'
                        ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/10'
                    }`}
                  >
                    <Layers className={`h-4 w-4 shrink-0 mt-0.5 ${role === 'lider_time' ? 'text-amber-200' : 'text-blue-500 dark:text-amber-300'}`} />
                    <div>
                      <span className="block font-black">3. Líder de Time</span>
                      <span className={`block text-[10px] font-normal ${role === 'lider_time' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>Cultos, Visitantes e Voluntários do Time</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Se for Líder de Ministério -> Seleciona um ou mais Ministérios */}
              {role === 'lider_ministerio' && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between gap-1.5 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                      <span>Selecione seus Ministérios *</span>
                    </span>
                    <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-300">
                      {selectedMinistries.length} selecionado{selectedMinistries.length > 1 ? 's' : ''}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {ministryOptions.map((m) => {
                      const isSelected = selectedMinistries.includes(m.name);
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() => toggleSignupMinistry(m.name)}
                          className={`flex items-center justify-between gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all text-left ${
                            isSelected
                              ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500'
                              : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: isSelected ? '#ffffff' : m.color }}
                            />
                            <span className="truncate">{m.name}</span>
                          </div>
                          {isSelected && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                    Você pode selecionar mais de um ministério que lidera.
                  </p>
                </div>
              )}

              {/* Se for Líder de Time -> Seleciona o Time (1, 2, 3 ou 4) */}
              {role === 'lider_time' && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                    <Layers className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                    <span>Selecione o seu Time *</span>
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {TEAMS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTeam(t)}
                        className={`rounded-xl py-2 px-1 text-xs font-bold transition-all ${
                          team === t
                            ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-500'
                            : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-white/5 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/10'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Mensagem de orientação sobre aprovação */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 flex items-start gap-2 dark:border-white/5 dark:bg-white/5 dark:text-slate-400">
                <Clock className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400 mt-0.5" />
                <span>
                  O seu cadastro ficará <strong>pendente</strong> até a aprovação exclusiva dos Pastores no Painel de Liderança. Nenhum acesso é liberado antes da aprovação.
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-xs font-bold text-white shadow-lg shadow-blue-600/40 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50"
              >
                {loading ? 'Processando cadastro...' : 'Enviar Solicitação de Cadastro'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
