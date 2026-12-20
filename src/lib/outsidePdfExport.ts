import { jsPDF } from 'jspdf';

/**
 * PDF "Hangout | Resultados" no visual do modelo Outside:
 * fundo azul, texto branco e cards com contorno branco (páginas 960 x 540 pt).
 */

export interface OutsidePdfStats {
  celebracoes: number;
  visitantes: number;
  voluntarios: number;
  reconciliacoes: number;
  decisoes: number;
  batismos: number;
  participacoes: number;
}

export interface OutsideOrgChart {
  pastors: { name: string; title?: string }[];
  council: string[];
  ministries: { name: string; leaders: string[]; heads?: string }[];
}

export interface OutsidePdfPayload {
  fileName: string;
  bigNumbers: {
    scopeLabel: string;
    stats: OutsidePdfStats;
    volunteersCount: number;
    eventsCount: number;
  };
  year: string;
  months: { shortName: string; year: string; tags: string[]; stats: OutsidePdfStats }[];
  revival: { count: number; stats: OutsidePdfStats } | null;
  igrupos: { total: number; cities: { city: string; count: number }[] } | null;
  orgChart: OutsideOrgChart | null;
}

const W = 960;
const H = 540;
const M = 58; // margem lateral
const BG: [number, number, number] = [2, 104, 160];
const WHITE: [number, number, number] = [255, 255, 255];

function clean(input: string): string {
  return (input || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fmt(n: number): string {
  return (n || 0).toLocaleString('pt-BR');
}

function newPage(doc: jsPDF, first = false) {
  if (!first) doc.addPage([W, H], 'landscape');
  doc.setFillColor(...BG);
  doc.rect(0, 0, W, H, 'F');
  doc.setTextColor(...WHITE);
  doc.setDrawColor(...WHITE);
}

function cloud(doc: jsPDF, cx: number, cy: number, width: number) {
  const s = width / 64;
  const x = cx - width / 2;
  const y = cy - 20 * s;
  doc.setFillColor(...WHITE);
  doc.roundedRect(x + 6 * s, y + 23 * s, 50 * s, 15 * s, 7.5 * s, 7.5 * s, 'F');
  doc.circle(x + 15 * s, y + 27 * s, 11 * s, 'F');
  doc.circle(x + 28 * s, y + 19 * s, 14.5 * s, 'F');
  doc.circle(x + 49 * s, y + 27.5 * s, 9.5 * s, 'F');
}

function card(doc: jsPDF, x: number, y: number, w: number, h: number) {
  doc.setLineWidth(1.4);
  doc.setDrawColor(...WHITE);
  doc.roundedRect(x, y, w, h, 6, 6, 'S');
}

function title(doc: jsPDF, text: string, subtitle?: string, y = 62) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text(clean(text), M, y);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(clean(subtitle), M, y + 17);
  }
}

/** Número grande + legenda centralizados num card */
function statCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  value: string,
  label: string,
  valueSize = 40
) {
  card(doc, x, y, w, h);
  const lines = doc.setFont('helvetica', 'bold').setFontSize(10).splitTextToSize(clean(label), w - 24) as string[];
  const block = valueSize * 0.75 + 8 + lines.length * 12;
  const top = y + (h - block) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(valueSize);
  doc.text(value, x + w / 2, top + valueSize * 0.75, { align: 'center' });
  doc.setFontSize(10);
  lines.forEach((ln, i) => doc.text(ln, x + w / 2, top + valueSize * 0.75 + 18 + i * 12, { align: 'center' }));
}

/** Dois números separados por barra vertical ("47 | 7") */
function pairCard(doc: jsPDF, x: number, y: number, w: number, h: number, a: string, b: string, label: string, size = 40) {
  card(doc, x, y, w, h);
  const lines = doc.setFont('helvetica', 'bold').setFontSize(10).splitTextToSize(clean(label), w - 24) as string[];
  const block = size * 0.75 + 8 + lines.length * 12;
  const top = y + (h - block) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(size);
  const gap = 14;
  const wa = doc.getTextWidth(a);
  const wb = doc.getTextWidth(b);
  const total = wa + gap * 2 + wb;
  const sx = x + (w - total) / 2;
  const base = top + size * 0.75;
  doc.text(a, sx, base);
  doc.text(b, sx + wa + gap * 2, base);
  doc.setFillColor(...WHITE);
  doc.rect(sx + wa + gap - 1.5, base - size * 0.72, 3, size * 0.82, 'F');
  doc.setFontSize(10);
  lines.forEach((ln, i) => doc.text(ln, x + w / 2, base + 18 + i * 12, { align: 'center' }));
}

/** Texto corrido com trechos em negrito, quebrando linha dentro da largura */
function richParagraph(doc: jsPDF, parts: { t: string; b?: boolean }[], x: number, y: number, width: number, size: number) {
  doc.setFontSize(size);
  const words: { w: string; b: boolean }[] = [];
  for (const p of parts) for (const w of p.t.split(/\s+/).filter(Boolean)) words.push({ w, b: Boolean(p.b) });
  let cx = x;
  let cy = y;
  const lh = size * 1.22;
  for (const word of words) {
    doc.setFont('helvetica', word.b ? 'bold' : 'normal');
    const ww = doc.getTextWidth(word.w);
    const space = doc.getTextWidth(' ');
    if (cx > x && cx + ww > x + width) {
      cx = x;
      cy += lh;
    }
    doc.text(word.w, cx, cy);
    cx += ww + space;
  }
  return cy;
}

function coverPage(doc: jsPDF) {
  newPage(doc, true);
  cloud(doc, W / 2, 34, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(66);
  doc.text('Month otsd', 240, 292, { align: 'center' });

  const px = 520;
  const pw = 390;
  const endY = richParagraph(
    doc,
    [
      { t: 'Uma plataforma de' },
      { t: 'métricas', b: true },
      { t: 'criada pelo Hangout para o' },
      { t: 'Outside,', b: true },
      { t: 'com o propósito de levantar uma geração profética, organizada e intencional, preparada para influenciar as' },
      { t: 'sete esferas', b: true },
      { t: 'da sociedade e expandir o Reino de Deus com unidade, excelência e estratégia.' },
    ],
    px,
    108,
    pw,
    17
  );

  const boxY = endY + 26;
  const boxW = 250;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const boxLines = doc.splitTextToSize(
    'O Outside é mais do que um movimento jovem, é um estilo de vida que se recusa a viver no raso. Escolhemos pensar e agir fora do padrão do mundo, com ousadia, fé e propósito, seguindo a nuvem — atentos à presença e à direção de Deus, dispostos a ir para onde Ele nos conduzir.',
    boxW - 18
  ) as string[];
  const boxH = boxLines.length * 11 + 16;
  doc.setLineWidth(1);
  doc.roundedRect(px, boxY, boxW, boxH, 3, 3, 'S');
  boxLines.forEach((ln, i) => doc.text(ln, px + 9, boxY + 15 + i * 11));

  // setinha curva apontando para o quadro
  doc.setLineWidth(1.2);
  const ax = px + boxW + 10;
  const ay = boxY + boxH / 2 + 8;
  doc.lines([[14, 16, 36, 8, 44, -34]], ax, ay, [1, 1], 'S', false);
  doc.lines([[-8, 6], [8, 6]], ax + 8, ay - 6, [1, 1], 'S', false);
}

function bigNumbersPage(doc: jsPDF, p: OutsidePdfPayload) {
  newPage(doc);
  cloud(doc, W - 70, 46, 28);
  title(doc, `Big numbers (${p.bigNumbers.scopeLabel})`, 'Consolidado oficial de vidas, participações, voluntariado e celebrações');
  const s = p.bigNumbers.stats;
  const gap = 14;
  const fullW = W - 2 * M;
  const w3 = (fullW - 2 * gap) / 3;
  const y1 = 108;
  statCard(doc, M, y1, w3, 118, fmt(s.participacoes), 'participações nos cultos recebidas', 46);
  statCard(doc, M + w3 + gap, y1, w3, 118, fmt(s.visitantes), 'visitantes passaram pelo Hangout', 46);
  statCard(doc, M + 2 * (w3 + gap), y1, w3, 118, fmt(p.bigNumbers.volunteersCount), 'voluntários cadastrados hoje', 46);

  const w4 = (fullW - 3 * gap) / 4;
  const y2 = y1 + 118 + gap;
  const h2 = 150;
  statCard(doc, M, y2, w4, h2, fmt(s.decisoes), 'jovens tiveram um encontro com Jesus (Aceitaram Jesus)');
  statCard(doc, M + (w4 + gap), y2, w4, h2, fmt(s.reconciliacoes), 'filhos celebrados no retorno (Reconciliações)');
  statCard(doc, M + 2 * (w4 + gap), y2, w4, h2, fmt(s.batismos), 'jovens foram batizados, confirmando sua fé');
  pairCard(
    doc,
    M + 3 * (w4 + gap),
    y2,
    w4,
    h2,
    fmt(s.celebracoes),
    fmt(p.bigNumbers.eventsCount),
    `celebrações e ${p.bigNumbers.eventsCount} ${p.bigNumbers.eventsCount === 1 ? 'evento especial destacado' : 'eventos especiais destacados'}`
  );
}

function monthsPages(doc: jsPDF, p: OutsidePdfPayload) {
  for (let i = 0; i < p.months.length; i += 6) {
    newPage(doc);
    title(doc, 'months', `Consolidação mensal por data de culto — Ano ${p.year} (Jan–Dez)`);
    const gap = 14;
    const cw = (W - 2 * M - 2 * gap) / 3;
    const ch = 150;
    p.months.slice(i, i + 6).forEach((m, idx) => {
      const x = M + (idx % 3) * (cw + gap);
      const y = 104 + Math.floor(idx / 3) * (ch + gap);
      card(doc, x, y, cw, ch);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text(clean(m.shortName), x + 12, y + 24);
      const nw = doc.getTextWidth(clean(m.shortName));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(m.year, x + 12 + nw + 5, y + 24);

      // etiquetas de evento no canto direito
      let tx = x + cw - 10;
      doc.setFontSize(7.5);
      for (const tag of m.tags.slice(0, 2).reverse()) {
        const t = clean(tag);
        const tw = doc.getTextWidth(t) + 10;
        tx -= tw;
        doc.setLineWidth(0.8);
        doc.roundedRect(tx, y + 13, tw, 12, 3, 3, 'S');
        doc.text(t, tx + 5, y + 21.5);
        tx -= 4;
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const rows = [
        `Celebrações:${m.stats.celebracoes}`,
        `Visitantes:${m.stats.visitantes}`,
        `Voluntários:${m.stats.voluntarios}`,
        `Reconciliações:${m.stats.reconciliacoes}`,
        `Aceitaram Jesus:${m.stats.decisoes}`,
        `Batismos:${m.stats.batismos}`,
      ];
      rows.forEach((r, k) => doc.text(r, x + 12, y + 42 + k * 12));
      doc.setFont('helvetica', 'bold');
      doc.text('Participações nos cultos:', x + 12, y + ch - 14);
      doc.text(fmt(m.stats.participacoes), x + cw - 12, y + ch - 14, { align: 'right' });
    });
  }
}

function revivalPage(doc: jsPDF, p: OutsidePdfPayload) {
  if (!p.revival) return;
  newPage(doc);
  title(doc, 'Revival Night', `Primeiro culto de cada mês • Ano ${p.year}`);
  const r = p.revival;
  const gap = 14;
  const cw = (W - 2 * M - 2 * gap) / 3;
  const top = 104;
  const hh = 180;
  statCard(doc, M, top, cw, hh * 2 + gap, fmt(r.stats.participacoes), 'participações com avivalistas', 60);
  statCard(doc, M + cw + gap, top, cw, hh, fmt(r.stats.reconciliacoes), 'reencontros', 50);
  statCard(doc, M + 2 * (cw + gap), top, cw, hh, fmt(r.count), r.count === 1 ? 'noite de avivamento' : 'noites de avivamento', 50);
  pairCard(
    doc,
    M + cw + gap,
    top + hh + gap,
    cw,
    hh,
    fmt(r.stats.decisoes),
    fmt(r.stats.batismos),
    `${r.stats.decisoes} ${r.stats.decisoes === 1 ? 'decisão' : 'decisões'} por Jesus e ${r.stats.batismos} ${r.stats.batismos === 1 ? 'batismo' : 'batismos'} em águas`,
    50
  );
  statCard(doc, M + 2 * (cw + gap), top + hh + gap, cw, hh, fmt(r.stats.visitantes), 'visitantes', 50);
}

function igruposPage(doc: jsPDF, p: OutsidePdfPayload) {
  if (!p.igrupos) return;
  newPage(doc);
  title(doc, 'iGrupos', 'Quantidade atual de iGrupos em cada cidade');
  const items = [
    { v: fmt(p.igrupos.total), l: 'iGrupos no total' },
    ...p.igrupos.cities.map((c) => ({ v: fmt(c.count), l: `${c.count === 1 ? 'iGrupo' : 'iGrupos'} em ${c.city}` })),
  ];
  const gap = 14;
  const cols = Math.min(3, items.length);
  const cw = (W - 2 * M - (cols - 1) * gap) / cols;
  items.forEach((it, i) => {
    const x = M + (i % cols) * (cw + gap);
    const y = 104 + Math.floor(i / cols) * (170 + gap);
    statCard(doc, x, y, cw, 170, it.v, it.l, 56);
  });
}

function orgChartPages(doc: jsPDF, org: OutsideOrgChart | null) {
  if (!org) return;

  // Página: Pastores e Conselho
  newPage(doc);
  title(doc, 'Organograma Outside', 'Pastores e Conselho');
  const fullW = W - 2 * M;
  const gap = 14;
  let y = 100;
  if (org.pastors.length > 0) {
    const pw = (fullW - (org.pastors.length - 1) * gap) / org.pastors.length;
    org.pastors.forEach((ps, i) => {
      const x = M + i * (pw + gap);
      card(doc, x, y, pw, 58);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text(clean(ps.name), x + pw / 2, y + 27, { align: 'center' });
      if (ps.title) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setCharSpace(1.5);
        doc.text(clean(ps.title).toUpperCase(), x + pw / 2, y + 43, { align: 'center' });
        doc.setCharSpace(0);
      }
    });
    y += 58 + 24;
  }
  if (org.council.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setCharSpace(2);
    doc.text('CONSELHO', M, y);
    doc.setCharSpace(0);
    y += 12;
    const cols = 4;
    const cw = (fullW - (cols - 1) * 10) / cols;
    org.council.forEach((name, i) => {
      const x = M + (i % cols) * (cw + 10);
      const yy = y + Math.floor(i / cols) * (30 + 9);
      card(doc, x, yy, cw, 30);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(clean(name), x + cw / 2, yy + 19, { align: 'center' });
    });
  }

  // Páginas: Lideranças (6 ministérios por página)
  const cw = (fullW - 2 * gap) / 3;
  const ch = 176;
  for (let i = 0; i < org.ministries.length; i += 6) {
    newPage(doc);
    title(doc, 'Organograma Outside', 'Lideranças');
    org.ministries.slice(i, i + 6).forEach((m, idx) => {
      const x = M + (idx % 3) * (cw + gap);
      const yy = 100 + Math.floor(idx / 3) * (ch + gap);
      card(doc, x, yy, cw, ch);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(clean(m.name).toUpperCase(), x + cw / 2, yy + 19, { align: 'center' });
      doc.setLineWidth(1);
      doc.line(x, yy + 28, x + cw, yy + 28);
      doc.setFontSize(10);
      const maxRows = 9;
      m.leaders.slice(0, maxRows).forEach((ld, k) => doc.text(clean(ld), x + 12, yy + 46 + k * 13));
      if (m.leaders.length > maxRows) {
        doc.setFont('helvetica', 'normal');
        doc.text(`+${m.leaders.length - maxRows}`, x + 12, yy + 46 + maxRows * 13);
      }
      if (m.heads) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const hl = doc.splitTextToSize(`HEADS: ${clean(m.heads)}`, cw - 20) as string[];
        hl.slice(0, 2).forEach((ln, k) =>
          doc.text(ln, x + cw / 2, yy + ch - 10 - (Math.min(hl.length, 2) - 1 - k) * 10, { align: 'center' })
        );
      }
    });
  }
}

export async function generateOutsidePdf(p: OutsidePdfPayload): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [W, H] });
  coverPage(doc);
  bigNumbersPage(doc, p);
  monthsPages(doc, p);
  revivalPage(doc, p);
  igruposPage(doc, p);
  orgChartPages(doc, p.orgChart);
  doc.save(p.fileName);
}
