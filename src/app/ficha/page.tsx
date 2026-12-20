'use client';

import React, { useState, useEffect } from 'react';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { ContactType } from '@/types/hangout';
import { CONTACT_TYPE_OPTIONS, parseContactTypes } from '@/lib/visitorRegion';
import { 
  Flame, 
  User, 
  Phone, 
  MapPin,
  Sparkles, 
  Send, 
  CheckCircle2, 
  AlertTriangle,
  RefreshCw,
  Calendar
} from 'lucide-react';

function sanitizeAgeInput(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly === '') return '';
  return digitsOnly.replace(/^0+(?=\d)/, '');
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function SharedVisitorFichaPage() {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [city, setCity] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  // Várias opções podem ser marcadas ao mesmo tempo (ex: visitante + aceitou Jesus)
  const [contactTypes, setContactTypes] = useState<ContactType[]>(['visitante']);
  const contactType = contactTypes[0];
  const toggleContactType = (t: ContactType) =>
    setContactTypes((prev) => (prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : parseContactTypes([...prev, t])));
  const [visitDate, setVisitDate] = useState(() => getLocalTodayIso());
  const [availableCities, setAvailableCities] = useState<string[]>(['Cachoeirinha', 'Gravataí', 'Porto Alegre']);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isRevoked, setIsRevoked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function checkStatus() {
      try {
        setLoading(true);
        const [visRes, igRes] = await Promise.all([
          fetch('/api/shared/visitor'),
          fetch('/api/igroups').catch(() => null),
        ]);
        const data = await visRes.json();
        if (data.isActive === false) {
          setIsRevoked(true);
        }
        if (igRes && igRes.ok) {
          const igData = await igRes.json();
          if (Array.isArray(igData?.cities) && igData.cities.length > 0) {
            setAvailableCities(igData.cities);
          }
        }
      } catch (err) {
        console.warn('Erro ao checar status da captação:', err);
      } finally {
        setLoading(false);
      }
    }
    checkStatus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim()) {
      setErrorMsg('Por favor, informe o nome completo do contato.');
      return;
    }

    if (!phone.trim()) {
      setErrorMsg('Por favor, informe o telefone / WhatsApp para contato.');
      return;
    }

    const resolvedCity = city === '__custom__' ? customCity.trim() : city.trim();

    try {
      setSubmitting(true);
      const res = await fetch('/api/shared/visitor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          age: age.trim() ? parseInt(age, 10) : null,
          city: resolvedCity || null,
          neighborhood: neighborhood.trim() || null,
          contactType,
          contactTypes,
          visitDate: visitDate || getLocalTodayIso(),
          accompanied: false
        })
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.revoked || res.status === 403) {
          setIsRevoked(true);
        }
        setErrorMsg(data.error || 'Erro ao registrar contato.');
        return;
      }

      setIsSuccess(true);
    } catch {
      setErrorMsg('Falha de conexão ao enviar contato. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setFullName('');
    setPhone('');
    setAge('');
    setCity('');
    setCustomCity('');
    setNeighborhood('');
    setContactTypes(['visitante']);
    setVisitDate(getLocalTodayIso());
    setIsSuccess(false);
    setErrorMsg(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-100 text-slate-900 dark:bg-[#071324] dark:text-white p-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 shadow-xl shadow-blue-600/40">
          <Flame className="h-8 w-8 text-white animate-pulse" />
        </div>
        <p className="mt-4 text-xs font-bold text-blue-600 dark:text-blue-300">Carregando Captação de Contatos...</p>
      </div>
    );
  }

  if (isRevoked) {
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
            Link Temporariamente Desativado
          </h2>

          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            O link compartilhado para captação de contatos foi pausado ou revogado pela liderança do Hangout.
          </p>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-400">
            Outside & Ivales • Ministério Hangout
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-slate-100 text-slate-900 dark:bg-[#071324] dark:text-white flex flex-col justify-between py-6 px-4 sm:px-6 selection:bg-blue-600 selection:text-white transition-colors">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      {/* Container Centralizado */}
      <div className="mx-auto w-full max-w-lg pt-6 sm:pt-2">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-700 to-blue-500 shadow-xl shadow-blue-600/40 mb-2">
            <Flame className="h-6 w-6 text-white" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
            Captação de Contatos
          </h1>
          <p className="text-xs text-blue-600 dark:text-blue-300 font-medium mt-0.5">
            Outside & Ivales • Ministério Hangout
          </p>
        </div>

        {/* Card Principal */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-white/5 dark:backdrop-blur-xl">
          {isSuccess ? (
            /* Tela de Confirmação Sucesso */
            <div className="p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shadow-lg shadow-emerald-500/20 animate-in zoom-in-95">
                <CheckCircle2 className="h-9 w-9" />
              </div>

              <span className="inline-block rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                Cadastrado e Contabilizado no Culto!
              </span>

              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                Contato Registrado!
              </h2>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs mx-auto">
                O contato de <strong className="text-slate-900 dark:text-white">{fullName}</strong> ({contactTypes.map((t) => CONTACT_TYPE_OPTIONS.find((o) => o.value === t)?.label).filter(Boolean).join(' + ')}) foi salvo e somado automaticamente nos dados do culto.
              </p>

              <div className="pt-4">
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-xs font-bold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-700 transition-all active:scale-95"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Captar Outro Contato</span>
                </button>
              </div>
            </div>
          ) : (
            /* Formulário de Captação de Contatos */
            <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-4">
              <div className="border-b border-slate-100 dark:border-white/10 pb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Novo Contato</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Preencha os dados e selecione o tipo de contato captado no culto.
                </p>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Classificação do Contato */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-2">
                  Classificação no Culto * <span className="normal-case font-medium text-slate-500">(pode marcar mais de uma)</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CONTACT_TYPE_OPTIONS.map((opt) => {
                    const selected = contactTypes.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleContactType(opt.value)}
                        className={`flex items-center gap-2 rounded-2xl border p-2.5 text-left text-xs font-bold transition-all ${
                          selected
                            ? opt.activeClass
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-black/30 dark:text-slate-200 dark:hover:bg-white/10'
                        }`}
                      >
                        <span className="text-base leading-none">{opt.emoji}</span>
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1. Nome Completo */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Nome Completo *</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Nome completo do contato"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              {/* 2. Telefone / WhatsApp e Data do Culto */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Telefone / WhatsApp *</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="(00) 00000-0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Data do Culto</span>
                  </label>
                  <input
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white"
                  />
                </div>
              </div>

              {/* 3. Idade / Cidade / Bairro */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Idade
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Ex: 22"
                    value={age}
                    onChange={(e) => setAge(sanitizeAgeInput(e.target.value))}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Cidade / Região</span>
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white"
                  >
                    <option value="">Selecione a cidade</option>
                    {availableCities.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value="__custom__">+ Outra cidade...</option>
                  </select>
                </div>
              </div>

              {city === '__custom__' && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Nome da Cidade
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Canoas"
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Bairro</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: Eunice Nova"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-black/40 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              {/* Botão de Envio */}
              <div className="pt-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/40 hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Salvando Contato...' : 'Salvar Contato'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="text-center text-[11px] text-slate-500 mt-6">
        Outside & Ivales • Ministério Hangout — Captação de Contatos
      </footer>
    </div>
  );
}
