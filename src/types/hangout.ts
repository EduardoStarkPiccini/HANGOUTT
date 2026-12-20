export type UserRole = 
  | 'lider_base' 
  | 'conselho'
  | 'lider_ministerio'
  | 'lider_time' 
  | 'volunteer';

export type UserStatus = 'pending' | 'approved' | 'rejected' | 'inactive' | 'deleted';

export type ServiceStatus = 'draft' | 'submitted' | 'in_review' | 'returned' | 'approved';

export type HangoutPageKey = 
  | 'home'
  | 'dashboard' 
  | 'services' 
  | 'schedules' // NOVA ABA: ESCALAS
  | 'volunteers' 
  | 'visitors' 
  | 'igrupos'
  | 'integration'
  | 'leadership_tree'
  | 'user_admin'
  // Chaves mantidas temporariamente para compatibilidade se necessário
  | 'visitor_card'
  | 'ministries' 
  | 'reports' 
  | 'approvals';

export interface PastorNode {
  id: string;
  name: string;
  title?: string;
}

export interface CouncilCoupleNode {
  id: string;
  names: string;
  ministries: string[];
}

export interface CustomLeadershipMinistry {
  id: string;
  name: string;
  color: string;
}

export interface TreeMinistryLeaderItem {
  id: string;
  name: string;
}

export interface MinistryLeaderRecord {
  id: string;
  full_name: string;
  ministries: string[];
  profile_id?: string;
  source?: 'manual' | 'profile';
}

export interface LeadershipTreeData {
  pastors: PastorNode[];
  councilCouples: CouncilCoupleNode[];
  customMinistries: CustomLeadershipMinistry[];
  treeLeaders: Record<string, TreeMinistryLeaderItem[]>;
  ministryLeaders: MinistryLeaderRecord[];
}

export const DEFAULT_IGROUP_CITIES = ['Cachoeirinha', 'Gravataí', 'Porto Alegre'] as const;

export interface IGroup {
  id: string;
  leaders: string;
  city: string;
  neighborhood: string;
  /** Bairros vizinhos cujos visitantes também são encaminhados para este iGrupo */
  nearby_neighborhoods?: string[];
  meeting_day?: string;
  meeting_time?: string;
  phone?: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at?: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email?: string;
  phone?: string;
  role: UserRole;
  team?: string; // 'Time 1' | 'Time 2' | 'Time 3' | 'Time 4' | 'Liderança Base'
  ministry?: string; // Ministério que lidera (para lider_ministerio)
  status: UserStatus;
  is_active: boolean;
  avatar_url?: string;
  deleted_at?: string;
  deleted_by?: string;
  deleted_by_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface Schedule {
  id: string;
  schedule_date: string; // YYYY-MM-DD
  team: string; // 'Time 1', 'Time 2', 'Time 3', 'Time 4'
  title: string;
  service_time: string;
  service_id?: string;
  volunteer_ids: string[];
  ministry_assignments: Record<string, string[]>; // Nome do ministério -> IDs dos voluntários
  notes?: string;
  status: 'draft' | 'confirmed';
  created_by?: string;
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface BaseLeaderInfo {
  name: string;
  couple: string;
  role: 'lider_base';
  title: string;
}

export const OFFICIAL_BASE_LEADERS: BaseLeaderInfo[] = [
  { name: 'Ketlin Storck', couple: 'Ketlin Storck & Patrick Storck', role: 'lider_base', title: 'Pastores' },
  { name: 'Patrick Storck', couple: 'Ketlin Storck & Patrick Storck', role: 'lider_base', title: 'Pastores' },
];

export interface Ministry {
  id: string;
  name: string;
  description?: string;
  is_active: boolean;
  color_hex: string;
  volunteers_count?: number;
  leader_name?: string;
  created_at: string;
}

export interface Volunteer {
  id: string;
  full_name: string;
  name?: string; // alias para full_name
  cpf?: string;
  phone?: string;
  email?: string;
  status: 'active' | 'inactive';
  team?: string; // 'Time 1' | 'Time 2' | 'Time 3' | 'Time 4'
  ministry?: string; // Ministério principal
  ministries: string[];
  roles?: string[];
  profile_id?: string;
  times_served_month?: number;
  notes?: string;
  created_at: string;
  updated_at?: string;
}

export interface MinistryServingData {
  count: number;
  names?: string;
}

export type MinistryBreakdown = Record<string, MinistryServingData>;

export interface Service {
  id: string;
  service_date: string;
  service_name?: string;
  service_time?: string;
  preacher_name?: string; // Nome do pregador responsável pela ministração
  members_attendance: number; // Quantidade de membros presentes
  total_visitors: number; // Quantidade de visitantes
  decisions_jesus: number; // Quantidade de decisões por Cristo
  reconciliations: number; // Reconciliações (separado)
  baptism_decisions: number; // Decisões por batismo (separado)
  volunteers_served_count: number; // Quantidade de voluntários que serviram
  volunteers_served_ids?: string[]; // IDs dos voluntários selecionados
  ministry_breakdown?: MinistryBreakdown;
  serving_team?: string; // 'Time 1' | 'Time 2' | 'Time 3' | 'Time 4'
  notes?: string;
  status: ServiceStatus;
  total_attendance?: number; // Compatibilidade legada
  submitted_by?: string;
  submitted_by_name?: string;
  submitted_at?: string;
  reviewed_by?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  return_reason?: string;
  created_at: string;
  updated_at?: string;
}

export interface ServiceParticipation {
  id: string;
  service_id: string;
  volunteer_id: string;
  volunteer_name?: string;
  ministry_id: string;
  ministry_name?: string;
  role_name: string;
  status: 'scheduled' | 'confirmed' | 'absent';
  notes?: string;
  created_at: string;
}

export type ContactType = 'visitante' | 'aceitou_jesus' | 'batismo' | 'reconciliacao';

export interface ServiceVisitor {
  id: string;
  service_id?: string;
  full_name: string;
  age?: number;
  city?: string; // Cidade / Região do visitante
  neighborhood?: string;
  phone?: string;
  visit_date: string; // Data do culto / captação
  contact_type?: ContactType;
  /** Todas as opções marcadas para o contato (ex: visitante + aceitou Jesus) */
  contact_types?: ContactType[];
  accompanied: boolean; // false = sozinho, true = acompanhado
  contact_volunteer_name?: string; // Quem recebeu ou acompanhou
  registered_by_volunteer_id?: string;
  registered_by_name?: string;
  interests?: string[];
  notes?: string;
  // Conexão e confirmação de contato com iGrupos
  igrupo_contacted?: boolean;
  igrupo_contacted_at?: string;
  igrupo_contacted_by?: string;
  igrupo_contacted_group_id?: string;
  // Indicadores legados mantidos como opcionais para compatibilidade com dados existentes
  contacted_by_integration?: boolean;
  participated_igrupo?: boolean;
  participated_outblend?: boolean;
  // Arquivamento
  is_archived?: boolean;
  archived_at?: string;
  created_at: string;
}

export interface MonthlyMetricItem {
  month: string;
  monthKey: string;
  attendance: number;
  visitors: number;
  decisions_jesus: number;
  baptisms: number;
  reconciliations: number;
  volunteers_served: number;
  members: number;
}

export interface DashboardMetrics {
  totalNewPeople: number;
  totalVisitors: number;
  totalDecisionsJesus: number;
  totalReconciliations: number;
  totalBaptismDecisions: number;
  totalServicesCount: number;
  totalAttendance: number;
  totalMembersAttendance: number;
  distinctVolunteersServed: number;
  totalVolunteerParticipations: number;
  monthlyGrowth: {
    visitorsGrowthPct: number;
    attendanceGrowthPct: number;
    decisionsGrowthPct: number;
    volunteersGrowthPct: number;
  };
  monthlyData: MonthlyMetricItem[];
}

export interface SharedLink {
  id: string;
  token: string;
  type: 'service' | 'visitor_form' | 'volunteer_portal';
  resource_id?: string;
  title?: string;
  is_active: boolean;
  created_at: string;
  revoked_at?: string;
  created_by?: string;
}
