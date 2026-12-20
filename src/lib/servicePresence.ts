/**
 * Pessoas presentes no culto.
 *
 * Até 07/11/2026 o número lançado em "membros" era só de membros — os visitantes eram somados à parte
 * (é como os resultados de jan–nov foram fechados no PDF oficial).
 * A partir de 08/11/2026 a contagem do culto já inclui os visitantes, então eles não são somados de novo.
 */
export const HEADCOUNT_INCLUDES_VISITORS_FROM = '2026-11-08';

export function servicePresence(serviceDate: string | null | undefined, members: number, visitors: number): number {
  const m = Number(members) || 0;
  const v = Number(visitors) || 0;
  if (serviceDate && serviceDate < HEADCOUNT_INCLUDES_VISITORS_FROM) return m + v;
  return Math.max(m, v);
}
