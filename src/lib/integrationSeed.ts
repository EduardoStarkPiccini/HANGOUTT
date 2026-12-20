export type IntegrationStatus = 'pendente' | 'enviado' | 'integrado' | 'nao_integrado';

export const INTEGRATION_PERIOD_MONTHS = [
  { key: '2026-11', label: 'Novembro de 2026' },
  { key: '2026-12', label: 'Dezembro de 2026' },
  { key: '2027-01', label: 'Janeiro de 2027' },
  { key: '2027-02', label: 'Fevereiro de 2027' },
  { key: '2027-03', label: 'Março de 2027' },
  { key: '2027-04', label: 'Abril de 2027' },
  { key: '2027-05', label: 'Maio de 2027' },
  { key: '2027-06', label: 'Junho de 2027' },
  { key: '2027-07', label: 'Julho de 2027' },
  { key: '2027-08', label: 'Agosto de 2027' },
  { key: '2027-09', label: 'Setembro de 2027' },
  { key: '2027-10', label: 'Outubro de 2027' },
  { key: '2027-11', label: 'Novembro de 2027' },
  { key: '2027-12', label: 'Dezembro de 2027' },
];

export interface IntegrationSheetRow {
  id: string;
  month: string;
  order: number;
  name: string;
  phone: string;
  ministry: string;
  status: IntegrationStatus;
  observation: string;
  visitorId?: string;
  created_at?: string;
}

export interface InitialIntegrationSeedRow {
  order: number;
  name: string;
  phone: string;
  ministry: string;
  status: IntegrationStatus;
  observation: string;
}

export const INITIAL_NOV_2026_INTEGRATION_ROWS: InitialIntegrationSeedRow[] = [
  {
    order: 1,
    name: 'Eduarda Reginatto',
    phone: '(51) 9 8935-9990',
    ministry: 'Hangout',
    status: 'integrado',
    observation:
      'Realizou o treinamento do Hangout e está locada no Time 2. Ainda não conseguiu servir por problema de agenda. Seguimos em contato com ela.',
  },
  {
    order: 2,
    name: 'Laura Emanuelly Marcolan',
    phone: '(51) 9 9546-5087',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamada no Whats-App 2x mas não deu retorno. Seguimos em tentativa de contato.',
  },
  {
    order: 3,
    name: 'Mônica Dall Aqua',
    phone: '(51) 9 9357-2301',
    ministry: '-',
    status: 'enviado',
    observation: 'Tem interesse em participar no próximo Outblend. Ficamos de passar a data do próximo.',
  },
  {
    order: 4,
    name: 'Cecília',
    phone: '(51) 9 9896-8908',
    ministry: 'Projeção e Brigada',
    status: 'integrado',
    observation:
      'Entramos em contato com ela, mas a mesma foi ríspida e disse que vai no culto da família e serve na Projeção e Brigada. Entrar em contato novamente dia 20 para perguntar se alguma vez já foi no culto dos Jovens, o Outside.',
  },
  {
    order: 5,
    name: 'Evelyn Vitória oliveira',
    phone: '(51) 9 8964-5542',
    ministry: '-',
    status: 'enviado',
    observation:
      'Visitou o Outside algmas vezes mas por conta da faculdade não conseguiu mais ir. Tem muito interesse de vir no próximo Outblend , fiquei de mandar a inscrição assim que cair.',
  },
  {
    order: 6,
    name: 'Mariana Silva',
    phone: '(51) 9 8611-0567',
    ministry: '-',
    status: 'enviado',
    observation: 'Veio nos visitar 1x no Outside, estamos em contato mas demora para responder.',
  },
  {
    order: 7,
    name: 'Pamela (Amiga do João Miotto)',
    phone: '(51) 9 9289-5379',
    ministry: '-',
    status: 'nao_integrado',
    observation: 'Congrega em uma igreja em Esteio.',
  },
  {
    order: 8,
    name: 'Bruna (Amiga do João Miotto)',
    phone: '(51) 9 8934-4929',
    ministry: '-',
    status: 'enviado',
    observation: 'Não respondeu, seguimos em contato.',
  },
  {
    order: 9,
    name: 'Júlia Martini',
    phone: '(51) 9 9504-2723',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamamos 4x e não respondeu. Entrar em contato mês que vem.',
  },
  {
    order: 10,
    name: 'Gabrielli Almeida',
    phone: '(51) 9 9273-0938',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamei 2x mas não respondeu. Seguimos em tentativa de contato',
  },
  {
    order: 11,
    name: 'Isabelly',
    phone: '(51) 9 9487-9207',
    ministry: '-',
    status: 'enviado',
    observation: 'Visitou o Outside em Outubro com o irmão. Estamos conversando com o intuito de virem conhecer o Outblend.',
  },
  {
    order: 12,
    name: 'Juliana',
    phone: '(51) 9 8620-0342',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamamos 2x mas não passou retorno. Seguimos tentando contato.',
  },
  {
    order: 13,
    name: 'Jonas',
    phone: '(51) 9 8433-9683',
    ministry: '-',
    status: 'enviado',
    observation: 'Vai comparecer no próximo café. Fiquei de confirmar a data.',
  },
  {
    order: 14,
    name: 'Lucas Souza',
    phone: '(51) 9 9340-7315',
    ministry: '-',
    status: 'enviado',
    observation: 'Tinha confirmado ir no café anterior, mas acabou não comparecendo .',
  },
  {
    order: 15,
    name: 'João Marcel',
    phone: '(51) 9 9239-8361',
    ministry: '-',
    status: 'enviado',
    observation: 'Não pode ir neste pois tinha compromisso.',
  },
  {
    order: 16,
    name: 'Nicolas',
    phone: '(51) 9 8321-6442',
    ministry: '-',
    status: 'enviado',
    observation: 'Tinha confirmado ir no café anterior, mas acabou não comparecendo .',
  },
  {
    order: 17,
    name: 'Bruno',
    phone: '(51) 9 9816-1852',
    ministry: '-',
    status: 'enviado',
    observation: 'Tinha confirmado ir no café anterior, mas acabou não comparecendo .',
  },
  {
    order: 18,
    name: 'Bruno Jorge',
    phone: '(51) 9 9108-3663',
    ministry: '-',
    status: 'enviado',
    observation: 'Tentamos contato mas não tivemos retorno.',
  },
  {
    order: 19,
    name: 'Willian',
    phone: '(51) 9 9987-1203',
    ministry: '-',
    status: 'enviado',
    observation: 'Mora em Novo Hamburgo e não conseguiu ir .',
  },
  {
    order: 20,
    name: 'Eduardo Lopes',
    phone: '(51) 9 9371-8811',
    ministry: '-',
    status: 'enviado',
    observation: 'Entrar em contato para o próximo café.',
  },
  {
    order: 21,
    name: 'Antônio Joaquim',
    phone: '(51) 9 8319-9120',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamamos 2x mas não passou retorno. Seguimos tentando contato.',
  },
  {
    order: 22,
    name: 'André',
    phone: '(51) 9 9899-2845',
    ministry: '-',
    status: 'enviado',
    observation: 'Ficou de ir mas não obtive retorno.',
  },
  {
    order: 23,
    name: 'Willian',
    phone: '(51) 9 8575-9861',
    ministry: '-',
    status: 'enviado',
    observation: 'Ficou de ir mas não obtive retorno.',
  },
  {
    order: 24,
    name: 'Guilherme',
    phone: '(51) 9 8339-2669',
    ministry: '-',
    status: 'enviado',
    observation: 'Ficou de ir no próximo café.',
  },
  {
    order: 25,
    name: 'Gabriel',
    phone: '(51) 9 8033-4823',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamamos 2x mas não passou retorno. Seguimos tentando contato.',
  },
  {
    order: 26,
    name: 'Marcos',
    phone: '(51) 9 9714-8642',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamamos 2x mas não passou retorno. Seguimos tentando contato.',
  },
  {
    order: 27,
    name: 'Vínicius',
    phone: '(51) 9 8528-0293',
    ministry: '-',
    status: 'enviado',
    observation: 'Chamamos 2x mas não passou retorno. Seguimos tentando contato.',
  },
  {
    order: 28,
    name: 'Cristiano',
    phone: '(51) 9 9304-8878',
    ministry: '-',
    status: 'enviado',
    observation: 'Vamos encaminhar para o café da Família.',
  },
];
