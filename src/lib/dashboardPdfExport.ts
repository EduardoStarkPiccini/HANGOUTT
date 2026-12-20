import { jsPDF } from 'jspdf';
import type { DashboardHighlight } from '@/app/api/dashboard/highlights/route';

export interface PdfAggregatedMetrics {
  celebracoes: number;
  visitantes: number;
  voluntarios: number;
  reconciliacoes: number;
  decisoes: number;
  batismos: number;
  participacoes: number;
}

export interface PdfChartDatum {
  label: string;
  visitantes: number;
  membros: number;
  decisoes: number;
  batismos: number;
  reconciliacoes: number;
}

export interface PdfMonthItem {
  key: string;
  shortName: string;
  year: string;
  label: string;
  stats: PdfAggregatedMetrics;
  highlights: DashboardHighlight[];
}

export interface PdfHighlightSlideData {
  highlight: DashboardHighlight;
  monthLabel: string;
  linkedServicesCount: number;
  usesAllMonthServices: boolean;
  stats: PdfAggregatedMetrics;
  /** Texto do cabeçalho do slide (substitui o padrão quando informado) */
  headerTitle?: string;
  /** Subtítulo do slide (substitui o padrão quando informado) */
  subtitle?: string;
}

export interface DashboardPdfPayload {
  selectedMonthKey: string;
  currentPeriodLabel: string;
  totalNewPeople: number;
  totalBaptisms: number;
  totalDecisionsJesus: number;
  monthlyGrowth: { value: string; isPositive: boolean };
  monthServicesCount: number;
  chartData: PdfChartDatum[];
  bigNumbers: {
    scopeLabel: string;
    stats: PdfAggregatedMetrics;
    volunteersCount: number;
    eventsCount: number;
  };
  monthsFilterLabel: string;
  months: PdfMonthItem[];
  highlightSlides: PdfHighlightSlideData[];
}

// Cores da identidade Branco & Azul Claro
const C_WHITE: [number, number, number] = [255, 255, 255];
const C_ICE_BG: [number, number, number] = [240, 249, 255]; // #F0F9FF
const C_SKY_SOFT: [number, number, number] = [224, 242, 254]; // #E0F2FE
const C_SKY_BORDER: [number, number, number] = [125, 211, 252]; // #7DD3FC
const C_SKY_ACCENT: [number, number, number] = [56, 189, 248]; // #38BDF8
const C_SKY_PRIMARY: [number, number, number] = [14, 165, 233]; // #0EA5E9
const C_SKY_DEEP: [number, number, number] = [2, 132, 199]; // #0284C7
const C_NAVY: [number, number, number] = [3, 105, 161]; // #0369A1
const C_TEXT: [number, number, number] = [15, 23, 42]; // #0F172A
const C_MUTED: [number, number, number] = [71, 85, 105]; // #475569

/**
 * Remove emojis ou caracteres fora da página Latin-1 suportada pela fonte padrão Helvetica do jsPDF.
 */
function cleanPdfText(input: string): string {
  return (input || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Carrega /hangout-logo.jpg como data URL (quando disponível no browser) ou retorna null.
 */
async function loadHangoutLogoDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/hangout-logo.jpg');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Desenha o ícone vetorial da nuvem Hangout (silhueta idêntica ao logo).
 */
function drawHangoutCloudVector(
  doc: jsPDF,
  x: number,
  y: number,
  widthMm: number,
  color: [number, number, number] = C_SKY_PRIMARY
) {
  const s = widthMm / 64;
  doc.setFillColor(...color);
  // Base da nuvem (pílula inferior)
  doc.roundedRect(x + 6 * s, y + 23 * s, 50 * s, 15 * s, 7.5 * s, 7.5 * s, 'F');
  // Lóbulo esquerdo
  doc.circle(x + 15 * s, y + 27 * s, 11 * s, 'F');
  // Domo central principal
  doc.circle(x + 28 * s, y + 19 * s, 14.5 * s, 'F');
  // Lóbulo direito (com separação visual característica)
  doc.circle(x + 49 * s, y + 27.5 * s, 9.5 * s, 'F');
}

function drawSlideBackground(doc: jsPDF, isIceBg = true) {
  const pageW = 297;
  const pageH = 210;
  doc.setFillColor(...(isIceBg ? C_ICE_BG : C_WHITE));
  doc.rect(0, 0, pageW, pageH, 'F');

  // Faixa superior decorativa azul claro
  doc.setFillColor(...C_SKY_PRIMARY);
  doc.rect(0, 0, pageW, 3.2, 'F');

  // Moldura sutil azul claro na página
  doc.setDrawColor(...C_SKY_SOFT);
  doc.setLineWidth(0.5);
  doc.roundedRect(6, 7, pageW - 12, pageH - 14, 4, 4, 'S');
}

function drawSlideHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  badgeText: string,
  logoDataUrl: string | null,
  pageNum: number,
  totalPages: number
) {
  const left = 13;
  const top = 12;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'JPEG', left, top, 11, 11);
    } catch {
      drawHangoutCloudVector(doc, left, top + 2, 11, C_SKY_PRIMARY);
    }
  } else {
    drawHangoutCloudVector(doc, left, top + 2, 11, C_SKY_PRIMARY);
  }

  doc.setTextColor(...C_NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(cleanPdfText(title), left + 14.5, top + 5.5);

  doc.setTextColor(...C_MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(cleanPdfText(subtitle), left + 14.5, top + 10.5);

  // Badge à direita
  const cleanBadge = cleanPdfText(badgeText);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const badgeW = Math.min(82, doc.getTextWidth(cleanBadge) + 10);
  const badgeX = 284 - badgeW;
  doc.setFillColor(...C_SKY_SOFT);
  doc.setDrawColor(...C_SKY_BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(badgeX, top + 1.5, badgeW, 7.5, 3.5, 3.5, 'FD');
  doc.setTextColor(...C_NAVY);
  doc.text(cleanBadge, badgeX + badgeW / 2, top + 6.4, { align: 'center' });

  // Rodapé discreto
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const today = new Date().toLocaleDateString('pt-BR');
  doc.text(`HANGOUT • Relatório gerado em ${today}`, 13, 200.5);
  doc.text(`Página ${pageNum} de ${totalPages}`, 284, 200.5, { align: 'right' });
}

function drawCurvedArrow(
  doc: jsPDF,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  color: [number, number, number] = C_SKY_DEEP
) {
  doc.setDrawColor(...color);
  doc.setLineWidth(0.7);
  // Aproxima curva quadrática com segmentos suaves
  const steps = 14;
  let prevX = x1;
  let prevY = y1;
  let lastDx = 0;
  let lastDy = 0;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    doc.line(prevX, prevY, px, py);
    lastDx = px - prevX;
    lastDy = py - prevY;
    prevX = px;
    prevY = py;
  }

  // Ponta da seta orientada na direção do último segmento
  const angle = Math.atan2(lastDy, lastDx);
  const headLen = 2.6;
  const a1 = angle + Math.PI * 0.78;
  const a2 = angle - Math.PI * 0.78;
  doc.line(x2, y2, x2 + headLen * Math.cos(a1), y2 + headLen * Math.sin(a1));
  doc.line(x2, y2, x2 + headLen * Math.cos(a2), y2 + headLen * Math.sin(a2));
}

export async function generateDashboardPdf(payload: DashboardPdfPayload): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await loadHangoutLogoDataUrl();

  const monthsPerPage = 6;
  const monthPages: PdfMonthItem[][] = [];
  for (let i = 0; i < payload.months.length; i += monthsPerPage) {
    monthPages.push(payload.months.slice(i, i + monthsPerPage));
  }
  if (monthPages.length === 0) {
    monthPages.push([]);
  }

  const totalPages = 2 + monthPages.length + Math.max(1, payload.highlightSlides.length);
  let pageCursor = 1;

  // ===========================================================================
  // PÁGINA 1: VISÃO GERAL DO MÊS + 4 KPIS + GRÁFICO EM BARRAS
  // ===========================================================================
  drawSlideBackground(doc, false);
  drawSlideHeader(
    doc,
    'Dashboard Hangout',
    `Indicadores e evolução dos cultos — ${payload.currentPeriodLabel}`,
    payload.currentPeriodLabel,
    logoDataUrl,
    pageCursor++,
    totalPages
  );

  // 4 KPI Cards
  const kpis = [
    {
      label: 'NOVAS PESSOAS',
      value: String(payload.totalNewPeople),
      sub: `Visitantes acolhidos em ${payload.currentPeriodLabel}`,
    },
    {
      label: 'BATISMOS',
      value: String(payload.totalBaptisms),
      sub: 'Decisões por batismo no período',
    },
    {
      label: 'ACEITARAM JESUS',
      value: String(payload.totalDecisionsJesus),
      sub: 'Jovens que tiveram encontro com Jesus',
    },
    {
      label: 'CRESCIMENTO MENSAL',
      value: payload.monthlyGrowth.value,
      sub: 'Evolução em relação ao mês anterior',
    },
  ];

  const kpiGap = 5;
  const kpiW = (271 - kpiGap * 3) / 4;
  kpis.forEach((kpi, idx) => {
    const x = 13 + idx * (kpiW + kpiGap);
    const y = 30;
    doc.setFillColor(...C_ICE_BG);
    doc.setDrawColor(...C_SKY_BORDER);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, y, kpiW, 33, 4, 4, 'FD');

    // Nuvem Hangout no canto superior direito do card
    drawHangoutCloudVector(doc, x + kpiW - 11, y + 4.5, 7.5, C_SKY_ACCENT);

    doc.setTextColor(...C_NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(kpi.label, x + 5, y + 8.5);

    doc.setTextColor(...C_TEXT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text(cleanPdfText(kpi.value), x + 5, y + 20.5);

    doc.setTextColor(...C_MUTED);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    const subLines = doc.splitTextToSize(cleanPdfText(kpi.sub), kpiW - 10);
    doc.text(subLines.slice(0, 2), x + 5, y + 26.5);
  });

  // Caixa do Gráfico de Barras
  const chartBoxX = 13;
  const chartBoxY = 69;
  const chartBoxW = 271;
  const chartBoxH = 123;
  doc.setFillColor(...C_WHITE);
  doc.setDrawColor(...C_SKY_BORDER);
  doc.setLineWidth(0.45);
  doc.roundedRect(chartBoxX, chartBoxY, chartBoxW, chartBoxH, 5, 5, 'FD');

  doc.setTextColor(...C_NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Evolução dos Indicadores — ${cleanPdfText(payload.currentPeriodLabel)}`, chartBoxX + 6, chartBoxY + 9);
  doc.setTextColor(...C_MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    `Total de cultos no mês: ${payload.monthServicesCount} • Visitantes, Membros, Aceitaram Jesus, Batismos e Reconciliações`,
    chartBoxX + 6,
    chartBoxY + 14.5
  );

  // Área de plotagem vetorial
  const plotX = chartBoxX + 18;
  const plotY = chartBoxY + 23;
  const plotW = chartBoxW - 26;
  const plotH = 77;
  const baseY = plotY + plotH;

  const seriesMeta: Array<{ key: keyof PdfChartDatum; label: string; color: [number, number, number] }> = [
    { key: 'visitantes', label: 'Visitantes', color: [2, 132, 199] },
    { key: 'membros', label: 'Membros', color: [56, 189, 248] },
    { key: 'decisoes', label: 'Aceitaram Jesus', color: [14, 165, 233] },
    { key: 'batismos', label: 'Batismos', color: [6, 182, 212] },
    { key: 'reconciliacoes', label: 'Reconciliações', color: [125, 211, 252] },
  ];

  const validChartData =
    payload.chartData.length > 0 &&
    payload.chartData[0].label !== 'Sem cultos no mês' &&
    payload.chartData[0].label !== 'Sem cultos no período'
      ? payload.chartData
      : [];

  let maxVal = 10;
  for (const row of validChartData) {
    for (const s of seriesMeta) {
      const v = Number(row[s.key]) || 0;
      if (v > maxVal) maxVal = v;
    }
  }
  const niceMax = Math.ceil(maxVal / 5) * 5 || 10;

  // Linhas de grade horizontais (4 níveis)
  for (let i = 0; i <= 4; i++) {
    const gy = baseY - (plotH * i) / 4;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(String(Math.round((niceMax * i) / 4)), plotX - 3, gy + 1.5, { align: 'right' });
  }

  if (validChartData.length === 0) {
    doc.setTextColor(...C_MUTED);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Nenhum culto registrado neste período selecionado ainda.', plotX + plotW / 2, plotY + plotH / 2, {
      align: 'center',
    });
  } else {
    const groupW = plotW / validChartData.length;
    const barGap = validChartData.length > 8 ? 0.8 : 1.2;
    const barW = Math.min(8, Math.max(1.8, (groupW * 0.74) / seriesMeta.length - barGap));
    const clusterW = seriesMeta.length * barW + (seriesMeta.length - 1) * barGap;

    validChartData.forEach((datum, gIdx) => {
      const clusterStartX = plotX + gIdx * groupW + (groupW - clusterW) / 2;
      seriesMeta.forEach((s, sIdx) => {
        const val = Number(datum[s.key]) || 0;
        const barH = (val / niceMax) * plotH;
        const bx = clusterStartX + sIdx * (barW + barGap);
        const by = baseY - barH;
        if (barH > 0.3) {
          doc.setFillColor(...s.color);
          doc.roundedRect(bx, by, barW, barH, 0.8, 0.8, 'F');
        }
      });

      doc.setTextColor(...C_MUTED);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(cleanPdfText(datum.label), plotX + gIdx * groupW + groupW / 2, baseY + 5, {
        align: 'center',
      });
    });
  }

  // Legenda do gráfico
  let legX = plotX;
  const legY = baseY + 13.5;
  seriesMeta.forEach((s) => {
    doc.setFillColor(...s.color);
    doc.roundedRect(legX, legY - 2.6, 3.5, 3.5, 0.7, 0.7, 'F');
    doc.setTextColor(...C_TEXT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(s.label, legX + 5, legY);
    legX += 5 + doc.getTextWidth(s.label) + 9;
  });

  // ===========================================================================
  // PÁGINA 2: BIG NUMBERS (LAYOUT IGUAL À IMAGEM 2, EM BRANCO E AZUL CLARO)
  // ===========================================================================
  doc.addPage();
  drawSlideBackground(doc, true);
  drawSlideHeader(
    doc,
    `Big numbers (${payload.bigNumbers.scopeLabel})`,
    'Consolidado oficial de vidas, participações, voluntariado e celebrações',
    payload.bigNumbers.scopeLabel,
    logoDataUrl,
    pageCursor++,
    totalPages
  );

  // Título centralizado estilo slide
  drawHangoutCloudVector(doc, 141, 29, 15, C_SKY_PRIMARY);
  doc.setTextColor(...C_NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(`Big numbers (${cleanPdfText(payload.bigNumbers.scopeLabel)})`, 148.5, 47, { align: 'center' });

  const bnStats = payload.bigNumbers.stats;
  const drawFramedBigBox = (x: number, y: number, w: number, h: number, headline: string, numberHighlight: string) => {
    doc.setFillColor(...C_WHITE);
    doc.setDrawColor(...C_SKY_PRIMARY);
    doc.setLineWidth(0.75);
    doc.roundedRect(x, y, w, h, 3.5, 3.5, 'FD');

    doc.setTextColor(...C_NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text(cleanPdfText(numberHighlight), x + w / 2, y + 14.5, { align: 'center' });

    doc.setTextColor(...C_TEXT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    const wrapped = doc.splitTextToSize(cleanPdfText(headline), w - 12);
    doc.text(wrapped, x + w / 2, y + 23.5, { align: 'center' });
  };

  // Linha 1 (3 cards)
  const r1W = (271 - 12) / 3;
  drawFramedBigBox(
    13,
    56,
    r1W,
    38,
    'participações nos cultos recebidas',
    bnStats.participacoes.toLocaleString('pt-BR')
  );
  drawFramedBigBox(
    13 + r1W + 6,
    56,
    r1W,
    38,
    'visitantes passaram pelo Hangout',
    bnStats.visitantes.toLocaleString('pt-BR')
  );
  drawFramedBigBox(
    13 + (r1W + 6) * 2,
    56,
    r1W,
    38,
    'voluntários cadastrados hoje',
    payload.bigNumbers.volunteersCount.toLocaleString('pt-BR')
  );

  // Linha 2 (2 cards)
  const r2W = (271 - 8) / 2;
  drawFramedBigBox(
    13,
    102,
    r2W,
    39,
    'jovens tiveram um encontro com Jesus (Aceitaram Jesus)',
    bnStats.decisoes.toLocaleString('pt-BR')
  );
  drawFramedBigBox(
    13 + r2W + 8,
    102,
    r2W,
    39,
    'filhos celebrados no retorno (Reconciliações)',
    bnStats.reconciliacoes.toLocaleString('pt-BR')
  );

  // Linha 3 (2 cards)
  drawFramedBigBox(
    13,
    149,
    r2W,
    39,
    'jovens foram batizados, confirmando sua fé',
    bnStats.batismos.toLocaleString('pt-BR')
  );
  drawFramedBigBox(
    13 + r2W + 8,
    149,
    r2W,
    39,
    `${bnStats.celebracoes === 1 ? 'celebração' : 'celebrações'} e ${payload.bigNumbers.eventsCount} ${
      payload.bigNumbers.eventsCount === 1 ? 'evento especial destacado' : 'eventos especiais destacados'
    }`,
    `${bnStats.celebracoes.toLocaleString('pt-BR')} | ${payload.bigNumbers.eventsCount}`
  );

  // ===========================================================================
  // PÁGINAS 3+: MONTHS (6 MESES POR SLIDE, COM SETAS CURVAS + NUVEM HANGOUT)
  // ===========================================================================
  monthPages.forEach((group, groupIdx) => {
    doc.addPage();
    drawSlideBackground(doc, true);
    drawSlideHeader(
      doc,
      'months',
      `Consolidação mensal por data de culto — ${payload.monthsFilterLabel}`,
      monthPages.length > 1 ? `Bloco ${groupIdx + 1}/${monthPages.length}` : payload.monthsFilterLabel,
      logoDataUrl,
      pageCursor++,
      totalPages
    );

    const cols = 3;
    const colGap = 9;
    const cellW = (271 - colGap * 2) / cols;
    const startX = 13;
    const rowYStarts = [31, 114];

    group.forEach((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = startX + col * (cellW + colGap);
      const y = rowYStarts[row];
      const hasHighlight = m.highlights.length > 0;

      // Nome do mês lowercase estilo modelo
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14.5);
      doc.text(cleanPdfText(m.shortName), x, y + 5.5);

      const nameW = doc.getTextWidth(cleanPdfText(m.shortName));
      doc.setTextColor(...C_SKY_DEEP);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(m.year, x + nameW + 2.5, y + 5.5);

      // Caixa dos 7 indicadores
      const boxY = y + 8.5;
      const boxH = 51;
      doc.setFillColor(...C_WHITE);
      doc.setDrawColor(...(hasHighlight ? C_SKY_DEEP : C_SKY_BORDER));
      doc.setLineWidth(hasHighlight ? 0.85 : 0.5);
      doc.roundedRect(x, boxY, cellW, boxH, 2.5, 2.5, 'FD');

      const rows: Array<[string, string, boolean]> = [
        ['Celebrações:', String(m.stats.celebracoes), false],
        ['Visitantes:', String(m.stats.visitantes), false],
        ['Voluntários:', String(m.stats.voluntarios), false],
        ['Reconciliações:', String(m.stats.reconciliacoes), false],
        ['Aceitaram Jesus:', String(m.stats.decisoes), false],
        ['Batismos:', String(m.stats.batismos), false],
        ['Participações nos cultos:', m.stats.participacoes.toLocaleString('pt-BR'), true],
      ];

      rows.forEach(([label, val, isBoldTotal], rIdx) => {
        const ry = boxY + 6.5 + rIdx * 6.5;
        if (isBoldTotal) {
          doc.setDrawColor(...C_SKY_SOFT);
          doc.setLineWidth(0.35);
          doc.line(x + 3.5, ry - 4.2, x + cellW - 3.5, ry - 4.2);
          doc.setTextColor(...C_NAVY);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8);
        } else {
          doc.setTextColor(...C_TEXT);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.3);
        }
        doc.text(label, x + 4, ry);
        doc.setFont('helvetica', 'bold');
        doc.text(val, x + cellW - 4, ry, { align: 'right' });
      });

      // Setinha curva e nome do evento abaixo do card se houver destaque
      if (hasHighlight) {
        const firstH = m.highlights[0];
        drawCurvedArrow(doc, x + 7, boxY + boxH + 0.8, x + 7, boxY + boxH + 7, x + 16, boxY + boxH + 7, C_SKY_DEEP);
        drawHangoutCloudVector(doc, x + 17.5, boxY + boxH + 3.8, 6.2, C_SKY_PRIMARY);
        doc.setTextColor(...C_NAVY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        const extraCount = m.highlights.length > 1 ? ` (+${m.highlights.length - 1})` : '';
        const hLabel = cleanPdfText(`${firstH.title}${extraCount}`);
        const clipped = doc.splitTextToSize(hLabel, cellW - 26)[0] || hLabel;
        doc.text(clipped, x + 25, boxY + boxH + 8.3);
      }
    });
  });

  // ===========================================================================
  // PÁGINAS FINAIS: CULTOS, CONFERÊNCIAS & SÉRIES EM DESTAQUE (SLIDE 1)
  // ===========================================================================
  if (payload.highlightSlides.length === 0) {
    doc.addPage();
    drawSlideBackground(doc, true);
    drawSlideHeader(
      doc,
      'Eventos e Conferências em Destaque',
      'Espaço reservado para os próximos eventos especiais vinculados aos cultos',
      'Sem destaques cadastrados',
      logoDataUrl,
      pageCursor++,
      totalPages
    );

    drawHangoutCloudVector(doc, 138.5, 76, 20, C_SKY_ACCENT);
    doc.setTextColor(...C_NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Nenhum evento ou conferência destacado no momento', 148.5, 103, { align: 'center' });
    doc.setTextColor(...C_MUTED);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(
      'Ao marcar uma conferência ou evento especial no Dashboard ou em Dados de Cultos, um slide exclusivo aparecerá aqui.',
      148.5,
      112,
      { align: 'center' }
    );
  } else {
    payload.highlightSlides.forEach((item) => {
      doc.addPage();
      drawSlideBackground(doc, true);
      drawSlideHeader(
        doc,
        item.headerTitle || 'Evento em Destaque Hangout',
        item.subtitle ||
          `${item.monthLabel} • ${
            item.usesAllMonthServices ? 'Todos os cultos do mês' : `${item.linkedServicesCount} culto(s) selecionado(s)`
          }`,
        item.monthLabel,
        logoDataUrl,
        pageCursor++,
        totalPages
      );

      // Nuvem Hangout + Título Central do Evento
      drawHangoutCloudVector(doc, 141.5, 31, 14, C_SKY_PRIMARY);
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(24);
      doc.text(cleanPdfText(item.highlight.title), 148.5, 51, { align: 'center' });

      if (item.highlight.description) {
        doc.setTextColor(...C_MUTED);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(cleanPdfText(item.highlight.description), 148.5, 58, { align: 'center' });
      }

      // Setas curvas saindo do centro para esquerda e direita (igual Slide 1)
      drawCurvedArrow(doc, 128, 60, 125, 78, 86, 80, C_SKY_DEEP);
      drawCurvedArrow(doc, 169, 60, 172, 78, 211, 80, C_SKY_DEEP);

      // Coluna Esquerda: Participações
      doc.setFillColor(...C_WHITE);
      doc.setDrawColor(...C_SKY_PRIMARY);
      doc.setLineWidth(0.75);
      doc.roundedRect(18, 86, 78, 44, 3.5, 3.5, 'FD');
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text(item.stats.participacoes.toLocaleString('pt-BR'), 57, 104, { align: 'center' });
      doc.setTextColor(...C_TEXT);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      const leftLines = doc.splitTextToSize(
        `participações em ${cleanPdfText(item.highlight.title)}.`,
        68
      );
      doc.text(leftLines, 57, 114, { align: 'center' });

      // Coluna Centro (2 cards)
      doc.setFillColor(...C_WHITE);
      doc.setDrawColor(...C_SKY_PRIMARY);
      doc.roundedRect(109.5, 86, 78, 44, 3.5, 3.5, 'FD');
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text(item.stats.reconciliacoes.toLocaleString('pt-BR'), 148.5, 104, { align: 'center' });
      doc.setTextColor(...C_TEXT);
      doc.setFontSize(10.5);
      doc.text(
        `${item.stats.reconciliacoes === 1 ? 'reconciliação' : 'reconciliações'} com o amor de Deus.`,
        148.5,
        115,
        { align: 'center', maxWidth: 68 }
      );

      doc.setFillColor(...C_WHITE);
      doc.setDrawColor(...C_SKY_PRIMARY);
      doc.roundedRect(109.5, 138, 78, 44, 3.5, 3.5, 'FD');
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(
        `${item.stats.decisoes.toLocaleString('pt-BR')}  |  ${item.stats.batismos.toLocaleString('pt-BR')}`,
        148.5,
        154,
        { align: 'center' }
      );
      doc.setTextColor(...C_TEXT);
      doc.setFontSize(10);
      const centerBottomLines = doc.splitTextToSize(
        `Tivemos ${item.stats.decisoes} ${
          item.stats.decisoes === 1 ? 'decisão' : 'decisões'
        } por Jesus e ${item.stats.batismos} ${
          item.stats.batismos === 1 ? 'batismo' : 'batismos'
        } nas águas.`,
        68
      );
      doc.text(centerBottomLines, 148.5, 164, { align: 'center' });

      // Coluna Direita (2 cards)
      doc.setFillColor(...C_WHITE);
      doc.setDrawColor(...C_SKY_PRIMARY);
      doc.roundedRect(201, 86, 78, 30, 3.5, 3.5, 'FD');
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(String(item.stats.celebracoes), 240, 99, { align: 'center' });
      doc.setTextColor(...C_TEXT);
      doc.setFontSize(10);
      doc.text(
        item.stats.celebracoes === 1 ? 'culto / noite especial' : 'cultos / noites especiais',
        240,
        108,
        { align: 'center' }
      );

      doc.setFillColor(...C_WHITE);
      doc.setDrawColor(...C_SKY_PRIMARY);
      doc.roundedRect(201, 124, 78, 30, 3.5, 3.5, 'FD');
      doc.setTextColor(...C_NAVY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(String(item.stats.visitantes), 240, 137, { align: 'center' });
      doc.setTextColor(...C_TEXT);
      doc.setFontSize(10);
      doc.text('visitantes', 240, 146, { align: 'center' });
    });
  }

  doc.save(`Dashboard-Hangout-${payload.selectedMonthKey}.pdf`);
}
