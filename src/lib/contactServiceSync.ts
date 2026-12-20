import type { SupabaseClient } from '@supabase/supabase-js';
import { servicePresence } from '@/lib/servicePresence';
import { extractVisitorRegionMeta } from '@/lib/visitorRegion';

export interface CapturedContactCounts {
  visitors: number;
  decisions_jesus: number;
  baptism_decisions: number;
  reconciliations: number;
  totalContacts: number;
}

export async function getCapturedContactCountsForDate(
  client: SupabaseClient,
  visitDate: string,
  preferredServiceId?: string | null
): Promise<CapturedContactCounts> {
  const { data: rows, error } = await client
    .from('service_visitors')
    .select('id, service_id, visit_date, interests, neighborhood, contacted_by_integration, is_archived')
    .eq('visit_date', visitDate)
    .or('is_archived.is.null,is_archived.eq.false');

  if (error || !rows) {
    return {
      visitors: 0,
      decisions_jesus: 0,
      baptism_decisions: 0,
      reconciliations: 0,
      totalContacts: 0,
    };
  }

  let visitors = 0;
  let decisions_jesus = 0;
  let baptism_decisions = 0;
  let reconciliations = 0;

  // Se preferredServiceId for passado e houver múltiplos cultos no mesmo dia no futuro,
  // consideramos contatos vinculados àquele culto OU contatos gerais da mesma data sem service_id.
  const filtered = preferredServiceId
    ? rows.filter((r: any) => !r.service_id || r.service_id === preferredServiceId)
    : rows;

  for (const row of filtered) {
    const meta = extractVisitorRegionMeta(row);
    for (const t of meta.contact_types) {
      if (t === 'aceitou_jesus') decisions_jesus += 1;
      else if (t === 'batismo') baptism_decisions += 1;
      else if (t === 'reconciliacao') reconciliations += 1;
      else visitors += 1;
    }
  }

  return {
    visitors,
    decisions_jesus,
    baptism_decisions,
    reconciliations,
    totalContacts: visitors + decisions_jesus + baptism_decisions + reconciliations,
  };
}

export async function syncServiceMetricsFromContacts(
  client: SupabaseClient,
  visitDate?: string | null,
  preferredServiceId?: string | null
): Promise<void> {
  if (!visitDate) return;

  let targetService: any = null;

  if (preferredServiceId) {
    const { data } = await client
      .from('services')
      .select('id, service_date, members_attendance')
      .eq('id', preferredServiceId)
      .maybeSingle();
    if (data) targetService = data;
  }

  if (!targetService) {
    const { data: servicesOnDate } = await client
      .from('services')
      .select('id, service_date, members_attendance')
      .eq('service_date', visitDate)
      .order('created_at', { ascending: false });

    if (servicesOnDate && servicesOnDate.length > 0) {
      targetService = servicesOnDate[0];
    }
  }

  if (!targetService) return;

  const counts = await getCapturedContactCountsForDate(
    client,
    targetService.service_date || visitDate,
    targetService.id
  );

  const members = Number(targetService.members_attendance) || 0;
  const totalAttendance = servicePresence(targetService.service_date, members, counts.visitors);

  await client
    .from('services')
    .update({
      total_visitors: counts.visitors,
      decisions_jesus: counts.decisions_jesus,
      baptism_decisions: counts.baptism_decisions,
      reconciliations: counts.reconciliations,
      total_attendance: totalAttendance,
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetService.id);
}
