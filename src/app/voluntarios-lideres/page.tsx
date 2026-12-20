'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';
import { ThemeToggle } from '@/components/common/ThemeToggle';

type PublicVolunteer = { id: string; full_name: string; phone: string | null; ministries: string[]; status: string };
type MinistryOption = { name: string; color: string };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function VolunteerLeadersPortalPage() {
  const [ministries, setMinistries] = useState<MinistryOption[]>(() =>
    OFFICIAL_MINISTRIES.map((m) => ({ name: m.name, color: m.color }))
  );
  const [volunteers, setVolunteers] = useState<PublicVolunteer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string>('');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // formulário de novo voluntário
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [saving, setSaving] = useState(false);

  // edição
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadVolunteers = useCallback(async () => {
    try {
      const res = await fetch('/api/public/volunteers', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setVolunteers(data.volunteers || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVolunteers();
    // ministérios extras criados na aba Voluntários
    fetch('/api/volunteer-ministries', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.ministries)) return;
        setMinistries((prev) => {
          const next = [...prev];
          for (const m of data.ministries as { name: string; color?: string }[]) {
            if (m.name && !next.some((x) => sameName(x.name, m.name))) next.push({ name: m.name, color: m.color || '#64748B' });
          }
          return next;
        });
      })
      .catch(() => {});
  }, [loadVolunteers]);

  const countFor = useCallback(
    (name: string) => volunteers.filter((v) => v.ministries.some((m) => sameName(m, name))).length,
    [volunteers]
  );

  const list = useMemo(() => {
    if (!selected) return [];
    const q = search.trim().toLowerCase();
    return volunteers
      .filter((v) => v.ministries.some((m) => sameName(m, selected)))
      .filter((v) => !q || v.full_name.toLowerCase().includes(q) || (v.phone || '').includes(q))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
  }, [volunteers, selected, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !selected) return;
    setSaving(true);
    try {
      const res = await fetch('/api/public/volunteers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: newName.trim(), phone: newPhone.trim(), ministries: [selected] }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback('error', data.error || 'Não foi possível cadastrar.');
        return;
      }
      showFeedback(
        'success',
        data.merged
          ? `${data.name} já estava cadastrado(a) — adicionado(a) em ${selected}.`
          : `${newName.trim()} cadastrado(a) em ${selected}!`
      );
      setNewName('');
      setNewPhone('');
      await loadVolunteers();
    } catch {
      showFeedback('error', 'Erro de conexão. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (v: PublicVolunteer) => {
    setEditingId(v.id);
    setEditName(v.full_name);
    setEditPhone(v.phone || '');
  };

  const saveEdit = async (id: string) => {
    try {
      const res = await fetch('/api/public/volunteers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, full_name: editName, phone: editPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback('error', data.error || 'Não foi possível salvar.');
        return;
      }
      setEditingId(null);
      showFeedback('success', 'Cadastro atualizado!');
      await loadVolunteers();
    } catch {
      showFeedback('error', 'Erro de conexão. Tente novamente.');
    }
  };

  const removeFromMinistry = async (v: PublicVolunteer) => {
    const onlyThis = v.ministries.length <= 1;
    const msg = onlyThis
      ? `Tirar ${v.full_name} de ${selected}? Como ${v.full_name} só serve aqui, o cadastro será apagado.`
      : `Tirar ${v.full_name} de ${selected}? A pessoa continua nos outros ministérios.`;
    if (!confirm(msg)) return;
    try {
      const res = await fetch('/api/public/volunteers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, removeMinistry: selected }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback('error', data.error || 'Não foi possível remover.');
        return;
      }
      showFeedback('success', `${v.full_name} saiu de ${selected}.`);
      await loadVolunteers();
    } catch {
      showFeedback('error', 'Erro de conexão. Tente novamente.');
    }
  };

  const selectedColor = ministries.find((m) => sameName(m.name, selected))?.color || '#2563EB';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#070B14] dark:text-slate-100 transition-colors">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3 sm:px-6 shadow-xs dark:border-slate-800 dark:bg-[#0B1220]/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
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
                  Voluntários por Ministério
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Cadastro dos voluntários feito pelos líderes de cada ministério</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
        {feedback && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 1. Escolher o ministério */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-base font-black text-slate-900 dark:text-white">1. Escolha o seu ministério</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Toque no ministério que você lidera para ver e cadastrar os voluntários.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {ministries.map((m) => {
              const active = sameName(m.name, selected);
              return (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => {
                    setSelected(m.name);
                    setSearch('');
                    setEditingId(null);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-bold transition-all active:scale-95 ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white shadow-md'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: active ? '#fff' : m.color }} />
                    <span className="truncate">{m.name}</span>
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${active ? 'bg-white/20' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}>
                    {loading ? '…' : countFor(m.name)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {selected && (
          <>
            {/* 2. Cadastrar */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
                <UserPlus className="h-4 w-4" style={{ color: selectedColor }} />
                <span>2. Cadastrar voluntário em {selected}</span>
              </h2>
              <form onSubmit={handleAdd} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nome completo *"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm font-semibold focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="WhatsApp (opcional)"
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm focus:border-blue-500 focus:bg-white focus:outline-none sm:w-52 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={saving || !newName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60 active:scale-95"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  <span>Cadastrar</span>
                </button>
              </form>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Se a pessoa já estiver cadastrada em outro ministério, ela só é adicionada em {selected} — sem duplicar.
              </p>
            </section>

            {/* 3. Lista */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
                  <Users className="h-4 w-4" style={{ color: selectedColor }} />
                  <span>
                    Voluntários de {selected} ({countFor(selected)})
                  </span>
                </h2>
                <div className="relative sm:w-64">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar nome..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              {list.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
                  {search ? 'Ninguém encontrado com esse nome.' : `Nenhum voluntário cadastrado em ${selected} ainda.`}
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {list.map((v) => (
                    <li key={v.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      {editingId === v.id ? (
                        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
                          />
                          <input
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            placeholder="WhatsApp"
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm sm:w-44 dark:border-slate-700 dark:bg-slate-800"
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => saveEdit(v.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                            >
                              <Check className="h-3.5 w-3.5" /> Salvar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg border border-slate-200 px-2 py-1.5 text-slate-500 dark:border-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{v.full_name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {v.phone || 'Sem telefone'}
                              {v.ministries.length > 1 && ` • também em ${v.ministries.filter((m) => !sameName(m, selected)).join(', ')}`}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(v)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Pencil className="h-3 w-3" /> Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromMinistry(v)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3 w-3" /> Tirar
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
