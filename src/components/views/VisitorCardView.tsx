'use client';

import React, { useState } from 'react';
import { useHangout } from '@/context/HangoutContext';
import { useAuth } from '@/context/AuthContext';
import { ContactType } from '@/types/hangout';
import { CONTACT_TYPE_OPTIONS, parseContactTypes } from '@/lib/visitorRegion';
import { 
  ClipboardList, 
  CheckCircle2, 
  User, 
  Phone, 
  Calendar, 
  Users, 
  Sparkles, 
  Send,
  Share2,
  Link2,
  Copy,
  ExternalLink,
  Check,
  Loader2,
  X
} from 'lucide-react';

export const VisitorCardView: React.FC = () => {
  const { visitors, addVisitor, services } = useHangout();
  const { profile } = useAuth();

  const isTeamLeader = profile?.role === 'lider_time';
  const userTeam = profile?.team;

  const availableServices = isTeamLeader && userTeam
    ? services.filter(s => s.serving_team === userTeam)
    : services;

  // Form State (Nome completo, Telefone, Idade, Bairro, Tipo de Contato, Data)
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState<string>('');
  const [phone, setPhone] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  // Várias opções podem ser marcadas ao mesmo tempo (ex: visitante + aceitou Jesus)
  const [contactTypes, setContactTypes] = useState<ContactType[]>(['visitante']);
  const contactType = contactTypes[0];
  const toggleContactType = (t: ContactType) =>
    setContactTypes((prev) => (prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : parseContactTypes([...prev, t])));
  const [visitDate, setVisitDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);

  // Estado para Compartilhamento da Ficha de Visitante
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [sharedLink, setSharedLink] = useState<any | null>(null);
  const [loadingLink, setLoadingLink] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [togglingLink, setTogglingLink] = useState(false);

  const handleOpenShareModal = async () => {
    setIsShareModalOpen(true);
    setSharedLink(null);
    setLoadingLink(true);
    setLinkCopied(false);

    try {
      const res = await fetch('/api/shared/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'visitor_form',
          resourceId: 'global',
          title: 'Ficha de Visitantes Hangout',
          createdBy: profile?.id
        })
      });
      const data = await res.json();
      if (data.link) {
        setSharedLink(data.link);
      }
    } catch (err) {
      console.error('Erro ao gerar link da ficha:', err);
    } finally {
      setLoadingLink(false);
    }
  };

  const handleToggleLinkActive = async () => {
    if (!sharedLink) return;
    try {
      setTogglingLink(true);
      const res = await fetch('/api/shared/link', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: sharedLink.token,
          isActive: !sharedLink.is_active
        })
      });
      const data = await res.json();
      if (data.link) {
        setSharedLink(data.link);
      }
    } catch (err) {
      console.error('Erro ao alterar status da ficha:', err);
    } finally {
      setTogglingLink(false);
    }
  };

  const handleCopyGeneratedLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/ficha`;
    navigator.clipboard.writeText(url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      alert('Por favor, informe o nome completo do contato.');
      return;
    }

    try {
      setIsSubmitting(true);
      await addVisitor({
        full_name: fullName.trim(),
        age: age.trim() ? parseInt(age, 10) : undefined,
        phone: phone.trim() || undefined,
        neighborhood: neighborhood.trim() || undefined,
        contact_type: contactType,
        contact_types: contactTypes,
        visit_date: visitDate,
        accompanied: false
      });

      setSuccessMessage(true);
      setFullName('');
      setAge('');
      setPhone('');
      setNeighborhood('');
      setContactTypes(['visitante']);

      setTimeout(() => setSuccessMessage(false), 4000);
    } catch (err: any) {
      console.error(err);
      alert(err?.message ? `Erro ao salvar contato: ${err.message}` : 'Erro ao salvar contato.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">Captação de Contatos</h2>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
              Uso dos Voluntários
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Registro rápido durante os cultos com contagem automática nos dados daquela data
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleOpenShareModal}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 active:scale-95 transition-all"
            title="Compartilhar link da captação de contatos com voluntários"
          >
            <Share2 className="h-4 w-4" />
            <span>Compartilhar Captação</span>
          </button>

          <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 border border-blue-200/60">
            <ClipboardList className="h-4 w-4" />
            <span>Total: {visitors.length}</span>
          </div>
        </div>
      </div>

      {/* Grid Principal */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-3xl border-2 border-blue-500/30 bg-white shadow-xl shadow-blue-900/5">
            <div className="bg-gradient-to-r from-blue-700 to-blue-600 p-5 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-black uppercase tracking-wider">Captação de Contatos</h3>
                  <p className="text-[11px] text-blue-100">Outside & Ivales • Ministério Hangout</p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-md">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
              </div>
            </div>

            {successMessage && (
              <div className="flex items-center gap-2 bg-emerald-500 px-5 py-3 text-xs font-bold text-white transition-all">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Contato salvo! Quantidade contabilizada automaticamente no culto dessa data.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-7 dark:bg-slate-900">
              {/* Classificação do Contato */}
              <div>
                <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 block mb-2">
                  Classificação no Culto * <span className="normal-case font-medium text-slate-500">(pode marcar mais de uma)</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CONTACT_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleContactType(opt.value)}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-bold transition-all ${
                        contactTypes.includes(opt.value)
                          ? opt.activeClass
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span>{opt.emoji}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 1. Nome Completo */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                  <User className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Nome Completo *</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Nome completo do contato"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              {/* 2. Telefone / WhatsApp e Data */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Telefone / WhatsApp</span>
                  </label>
                  <input
                    type="tel"
                    placeholder="(00) 00000-0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                    <Calendar className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Data do Culto</span>
                  </label>
                  <input
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* 3. Idade / Bairro */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Idade</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Ex: 22"
                    value={age}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, '');
                      setAge(clean === '' ? '' : clean.replace(/^0+(?=\d)/, ''));
                    }}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">Bairro</label>
                  <input
                    type="text"
                    placeholder="Ex: Centro"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm font-semibold text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500"
                  />
                </div>
              </div>

              {/* Botão de Envio */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition-all hover:bg-blue-700 active:scale-98 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{isSubmitting ? 'Salvando Contato...' : 'Salvar Contato'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Lista de Contatos Recentes */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-bold text-slate-900 dark:text-white text-sm">Contatos Captados Recentemente</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Últimos registros lançados pela equipe</p>

            <div className="mt-4 space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {visitors.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <ClipboardList className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200">Nenhum contato captado ainda</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Preencha o formulário ao lado durante o culto.</p>
                </div>
              ) : (
                visitors.slice(0, 10).map((v) => {
                  const typeMeta = CONTACT_TYPE_OPTIONS.find((o) => o.value === (v.contact_type || 'visitante')) || CONTACT_TYPE_OPTIONS[0];
                  return (
                    <div key={v.id} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className={`mb-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}>
                            <span>{typeMeta.emoji}</span>
                            <span>{typeMeta.shortLabel}</span>
                          </span>
                          <h4 className="font-bold text-slate-900 dark:text-white text-sm">{v.full_name}</h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {v.age ? `${v.age} anos` : 'Idade n/d'} • {v.phone || 'Sem telefone'}{v.neighborhood ? ` • ${v.neighborhood}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between border-t border-slate-200/50 dark:border-slate-700 pt-2 text-[10px] text-slate-500 dark:text-slate-400">
                        <span>Culto: {new Date((v.visit_date || v.created_at) + ((v.visit_date && v.visit_date.length === 10) ? 'T00:00:00' : '')).toLocaleDateString('pt-BR')}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Compartilhamento */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Cabeçalho */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-base">Link de Captação de Contatos</h3>
                  <p className="text-xs text-slate-500">Outside & Ivales • Ministério Hangout</p>
                </div>
              </div>
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Conteúdo */}
            <div className="p-6 space-y-5">
              {loadingLink ? (
                <div className="flex flex-col items-center justify-center py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                  <p className="mt-2 text-xs font-bold text-slate-500">Verificando link seguro...</p>
                </div>
              ) : (
                <>
                  {/* Status do Link */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Status do Formulário</span>
                    {sharedLink?.is_active ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        Ativo e Aberto para Cadastros
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 border border-rose-200">
                        <span className="h-2 w-2 rounded-full bg-rose-500"></span>
                        Desativado / Fechado
                      </span>
                    )}
                  </div>

                  {/* Campo de URL com Botão de Copiar */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Link Direto para Enviar aos Voluntários
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          readOnly
                          value={typeof window !== 'undefined' ? `${window.location.origin}/ficha` : ''}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3 pr-10 text-xs font-mono font-medium text-slate-700 select-all focus:outline-none"
                        />
                        <Link2 className="absolute right-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                      </div>
                      <button
                        onClick={handleCopyGeneratedLink}
                        disabled={!sharedLink?.is_active}
                        className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-all shrink-0 shadow-xs ${
                          linkCopied
                            ? 'bg-emerald-600 text-white'
                            : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95 disabled:opacity-50'
                        }`}
                      >
                        {linkCopied ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Botões Rápidos de Ação */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      onClick={() => {
                        const url = `${window.location.origin}/ficha`;
                        window.open(url, '_blank');
                      }}
                      disabled={!sharedLink?.is_active}
                      className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors"
                    >
                      <ExternalLink className="h-4 w-4 text-slate-500" />
                      <span>Abrir Formulário</span>
                    </button>

                    <button
                      onClick={() => {
                        const url = `${window.location.origin}/ficha`;
                        const text = encodeURIComponent(`Ficha Oficial do Visitante - Hangout Outside & Ivales:\n${url}`);
                        window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
                      }}
                      disabled={!sharedLink?.is_active}
                      className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                    >
                      <span>Compartilhar WhatsApp</span>
                    </button>
                  </div>

                  {/* Informações de Segurança e Funcionamento */}
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs text-blue-900 leading-relaxed">
                    <p className="font-bold flex items-center gap-1.5 text-blue-950 mb-1">
                      <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                      Como funciona a ficha compartilhada?
                    </p>
                    <p className="text-slate-600 text-[11px]">
                      Os voluntários abrem o formulário no celular para cadastrar visitantes (nome, telefone, data e responsável pelo acolhimento). As fichas caem automaticamente aqui no painel em tempo real. Os voluntários não têm acesso a nenhuma outra área do sistema.
                    </p>
                  </div>

                  {/* Botão de Revogar / Reativar Acesso */}
                  {sharedLink && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div className="text-[11px] text-slate-500">
                        {sharedLink.is_active ? 'Fechar formulário para novos envios?' : 'Reabrir formulário para envios?'}
                      </div>
                      <button
                        onClick={handleToggleLinkActive}
                        disabled={togglingLink}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                          sharedLink.is_active
                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {togglingLink && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>
                          {sharedLink.is_active ? 'Desativar Formulário' : 'Reativar Formulário'}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Rodapé */}
            <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-4 flex justify-end">
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
