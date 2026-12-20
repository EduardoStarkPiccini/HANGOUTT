'use client';

import { useEffect, useState } from 'react';
import { OFFICIAL_MINISTRIES } from '@/lib/supabase/service';

export interface MinistryOption {
  name: string;
  description: string;
  color: string;
}

/**
 * Todos os ministérios da Estrutura da Liderança: os oficiais + os cadastrados lá, sem repetir.
 */
export function useLeadershipMinistries(): MinistryOption[] {
  const [list, setList] = useState<MinistryOption[]>(() =>
    OFFICIAL_MINISTRIES.map((m) => ({ name: m.name, description: m.description, color: m.color }))
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/leadership?scope=ministries', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.customMinistries)) return;
        const merged: MinistryOption[] = OFFICIAL_MINISTRIES.map((m) => ({
          name: m.name,
          description: m.description,
          color: m.color,
        }));
        for (const c of data.customMinistries as { name: string; color?: string }[]) {
          const name = String(c.name || '').trim();
          if (!name || merged.some((m) => m.name.toLowerCase() === name.toLowerCase())) continue;
          merged.push({ name, description: '', color: c.color || '#0EA5E9' });
        }
        setList(merged);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return list;
}
