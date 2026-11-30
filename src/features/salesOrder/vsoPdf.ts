/**
 * Vehicle Sales Order (VSO) — a clean vector redraw of the dealer's printed form, optionally filled in.
 *
 * Every position and font size below was measured from the dealer's scanned form (A4, points, measured from the
 * TOP of the page) so the redraw sits exactly where the original does. The original uses Calibri; Carlito is its
 * metric-compatible open font, so widths and sizes match. Two headings use a bold serif (Times-Bold).
 *
 * This file must stay free of app imports: it is also run directly by Node to produce preview renders.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

export const DELIVERY_OPTIONS = ['1-2', '2-3', '3-4', 'other'] as const;
export type DeliveryOption = (typeof DELIVERY_OPTIONS)[number];

/** All values are display strings (already formatted) so the PDF prints exactly what the SA saw. */
export interface VsoFields {
  orderNo: string;
  date: string;
  soldTo: string;
  icNo: string;
  address: string;
  companyNo: string;
  soldBy: string;
  makeModel: string;
  colour: string;
  cubicCapacity: string;
  yearMake: string;
  regNo: string;
  sellingPrice: string;
  inspection: string;
  numberPlate: string;
  accessories: string;
  extraLabel: string;
  extra: string;
  totalRetail: string;
  less1Label: string;
  less1: string;
  less2Label: string;
  less2: string;
  totalRetailBased: string;
  roadTax: string;
  registrationFee: string;
  hpOwnership: string;
  retailWithoutInsurance: string;
  insurancePremium: string;
  ncdPct: string;
  ncd: string;
  windscreen: string;
  netInvoice: string;
  deposit: string;
  downpayment: string;
  tradeIn: string;
  balanceFinance: string;
  bank: string;
  branch: string;
  loanAmount: string;
  financePeriod: string;
  interestRate: string;
  delivery: DeliveryOption | '';
  deliveryOther: string;
  regSelection: 'yes' | 'no' | '';
  amount: string;
  chequeNo: string;
  customerName: string;
}

export interface VsoFonts {
  regular: Uint8Array | ArrayBuffer;
  bold: Uint8Array | ArrayBuffer;
}

const PAGE_W = 595;
const PAGE_H = 842;
const INK = rgb(0, 0, 0);
const FILL = rgb(0.05, 0.12, 0.45); // filled-in values: dark blue, like a pen

interface Fonts { r: PDFFont; b: PDFFont; tb: PDFFont }

/** Wrapper that takes top-origin coordinates (as measured on the form). */
class Canvas {
  private page: PDFPage;
  readonly f: Fonts;
  constructor(page: PDFPage, f: Fonts) {
    this.page = page;
    this.f = f;
  }
  text(t: string, x: number, base: number, size: number, font: PDFFont, color = INK) {
    if (t) this.page.drawText(t, { x, y: PAGE_H - base, size, font, color });
  }
  /** Draws text right-aligned to `right`. */
  textR(t: string, right: number, base: number, size: number, font: PDFFont, color = INK) {
    this.text(t, right - font.widthOfTextAtSize(t, size), base, size, font, color);
  }
  textC(t: string, cx: number, base: number, size: number, font: PDFFont, color = INK) {
    this.text(t, cx - font.widthOfTextAtSize(t, size) / 2, base, size, font, color);
  }
  hline(x1: number, x2: number, y: number, w = 0.75) {
    this.page.drawLine({ start: { x: x1, y: PAGE_H - y }, end: { x: x2, y: PAGE_H - y }, thickness: w, color: INK });
  }
  vline(x: number, y1: number, y2: number, w = 0.75) {
    this.page.drawLine({ start: { x, y: PAGE_H - y1 }, end: { x, y: PAGE_H - y2 }, thickness: w, color: INK });
  }
  rect(x: number, y: number, w: number, h: number, bw = 0.9) {
    this.page.drawRectangle({ x, y: PAGE_H - y - h, width: w, height: h, borderWidth: bw, borderColor: INK });
  }
  poly(points: [number, number][], color = INK) {
    const d = points.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ') + ' Z';
    // drawSvgPath uses a y-down coordinate system relative to (x, y) — origin at the page's top-left here.
    this.page.drawSvgPath(d, { x: 0, y: PAGE_H, color, borderWidth: 0 });
  }
  tick(x: number, y: number, w: number, h: number) {
    const p = (fx: number, fy: number) => ({ x: x + w * fx, y: PAGE_H - (y + h * fy) });
    this.page.drawLine({ start: p(0.2, 0.55), end: p(0.42, 0.8), thickness: 1.6, color: FILL });
    this.page.drawLine({ start: p(0.42, 0.8), end: p(0.82, 0.18), thickness: 1.6, color: FILL });
  }
  /** Shrinks text to fit `maxW` (never below 70 % of `size`). */
  fit(t: string, maxW: number, size: number, font: PDFFont): number {
    const w = font.widthOfTextAtSize(t, size);
    return w <= maxW ? size : Math.max(size * 0.7, (size * maxW) / w);
  }
}

// ───────────────────────────── geometry (pt, top-origin) ─────────────────────────────

const BOX = { left: 31, right: 538.4, top: 119.3 };
const SEP = { row1: 203.1, row2: 226.8, row3: 250.1, bottom: 648.5 };
const MAIN_DIV = 316.5;
const RIGHT_SPLIT = 427.8;
const LABEL_X = 31.5; // price-table labels
const VAL = { x1: 201, x2: 304 }; // value lines in the (RM) column
const COLON_L = 113.2;
const COLON_R = 424.6;
const FIN_LINE = { x1: 431, x2: 531 };

const S = { label: 9.65, head: 10.5, cell: 8.5, fin: 9.45, ack: 9.2, agree: 8.55, value: 9.8 };

/** Price rows: label, bold?, line y, field. A null label = line only. */
const PRICE_ROWS: { label: string | null; bold?: boolean; base: number; line: number; field: keyof VsoFields; thick?: boolean }[] = [
  { label: 'Selling Price', base: 274.5, line: 277.4, field: 'sellingPrice' },
  { label: 'Inspection & Handling Charges', base: 287.8, line: 289.9, field: 'inspection' },
  { label: 'Number Plate', base: 301.1, line: 303.8, field: 'numberPlate' },
  { label: 'Accessories', base: 315.3, line: 317.3, field: 'accessories' },
  { label: null, base: 328.9, line: 330.9, field: 'extra' },
  { label: 'Total Retail Price', bold: true, base: 343.2, line: 345.8, field: 'totalRetail', thick: true },
  { label: '(-) Less', base: 371.6, line: 373.7, field: 'less1' },
  { label: null, base: 384, line: 386.0, field: 'less2' },
  { label: 'Total Retail Based Price', bold: true, base: 417.8, line: 419.2, field: 'totalRetailBased', thick: true },
  { label: 'Road Tax', base: 433.3, line: 433.3, field: 'roadTax' },
  { label: 'Registration Fee', base: 447.9, line: 447.2, field: 'registrationFee' },
  { label: 'H. P. Ownership', base: 461.8, line: 461.3, field: 'hpOwnership' },
  { label: 'Retail Price Without Insurance', bold: true, base: 498.5, line: 499.9, field: 'retailWithoutInsurance', thick: true },
  { label: 'Insurance Premium', base: 512.7, line: 514.2, field: 'insurancePremium' },
  { label: null, base: 527, line: 528.3, field: 'ncd' }, // "Less : NCD   %" drawn separately
  { label: 'Windscreen', base: 541.7, line: 542.7, field: 'windscreen' },
  { label: 'Net Invoice Price / OTR with Insurance', bold: true, base: 569, line: 571.1, field: 'netInvoice', thick: true },
  { label: 'Deposit', base: 599, line: 599.1, field: 'deposit' },
  { label: 'Downpayment', base: 612.7, line: 613.2, field: 'downpayment' },
  { label: 'Trade In Value', base: 627.3, line: 626.5, field: 'tradeIn' },
  { label: 'Balance Due From Finance', bold: true, base: 640.4, line: 641.5, field: 'balanceFinance', thick: true },
];

const FINANCE_ROWS: { label: string; base: number; line: number; field: keyof VsoFields }[] = [
  { label: 'Bank', base: 287.1, line: 288.4, field: 'bank' },
  { label: 'Branch', base: 313.5, line: 316.6, field: 'branch' },
  { label: 'Loan Amount', base: 341.5, line: 344.1, field: 'loanAmount' },
  { label: 'Finance Period', base: 368.9, line: 372.0, field: 'financePeriod' },
  { label: 'Interest Rate', base: 397.4, line: 399.7, field: 'interestRate' },
];

const BOXES = {
  w: 19.4,
  h: 15,
  leftX: 328.7,
  rightX: 430.7,
  rows: [540.8, 569.8, 624.8],
};

// ───────────────────────────── drawing ─────────────────────────────

function drawLogo(c: Canvas) {
  // Three-diamond mark: three 60° rhombi meeting at one point.
  const cx = 65;
  const cy = 61.3;
  const L = 30.2; // long diagonal
  const hw = L * 0.2887; // half short diagonal (60° rhombus)
  for (const deg of [-90, 30, 150]) {
    const a = (deg * Math.PI) / 180;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const nx = -uy;
    const ny = ux;
    c.poly([
      [cx, cy],
      [cx + (ux * L) / 2 + nx * hw, cy + (uy * L) / 2 + ny * hw],
      [cx + ux * L, cy + uy * L],
      [cx + (ux * L) / 2 - nx * hw, cy + (uy * L) / 2 - ny * hw],
    ]);
  }
  c.textC('MITSUBISHI', 62.6, 89.6, 10.9, c.f.b);
  c.textC('MOTORS', 62.8, 99.7, 10.25, c.f.b);
}

function drawTemplate(c: Canvas) {
  const { r, b, tb } = c.f;
  drawLogo(c);

  // Letterhead
  c.text('LOFTY AMBITION SDN BHD', 123.9, 40, 13.07, tb);
  c.text('( Company No.: 1032519-P)', 121.9, 51.2, 8.75, r);
  c.text('No. 81, Jalan Kuala Kangsar, 30010 Ipoh, Perak Darul Ridzuan.', 121.9, 63.2, 8.75, r);
  c.text('TEL : 05-506 0118', 121.9, 74.8, 8.75, r);
  c.text('FAX : 05-506 0119', 190.8, 74.8, 8.75, r);
  c.text('(SST ID No.: A11-1808-31010889)', 121.7, 91.6, 9.8, b);
  c.text('VEHICLE SALES ORDER', 122.4, 110.9, 10.03, tb);
  c.text('NO. :', 435.8, 114.2, 10.4, b);

  // Outer frame of the top block
  c.hline(BOX.left, BOX.right, BOX.top, 1);
  c.vline(BOX.left, BOX.top, SEP.row3, 1);
  c.vline(BOX.right, BOX.top, SEP.bottom, 1);

  // Customer block
  const left: [string, number, number][] = [['Sold To', 138.4, 143.5], ['I/C No.', 155.6, 160.7], ['Address', 172.9, 177.2]];
  for (const [label, base, line] of left) {
    c.text(label, 33.6, base, S.head, r);
    c.text(':', COLON_L, base, S.head, r);
    c.hline(121, label === 'Address' ? 350 : 307, line);
  }
  c.hline(121, 350, 193.8);
  const right: [string, number, number][] = [['Date', 138.1, 145], ['Company No.', 155.6, 162], ['Sold By', 173.5, 178.6]];
  for (const [label, base, line] of right) {
    c.text(label, 352.5, base, S.head, r);
    c.text(':', COLON_R, base, S.head, r);
    c.hline(432, 532, line);
  }
  c.hline(432, 532, 194.6);

  // Vehicle rows
  c.hline(BOX.left, BOX.right, SEP.row1, 1);
  c.hline(BOX.left, BOX.right, SEP.row2, 1);
  c.hline(BOX.left, BOX.right, SEP.row3, 1);
  c.vline(307.6, SEP.row1, SEP.row2, 1);
  c.vline(205, SEP.row2, SEP.row3, 1);
  c.vline(332, SEP.row2, SEP.row3, 1);
  c.textC('MAKE & MODEL', (BOX.left + 307.6) / 2, 211, S.cell, b);
  c.textC('COLOUR', (307.6 + BOX.right) / 2, 211, S.cell, b);
  c.textC('CUBIC CAPACITY', (BOX.left + 205) / 2, 234.8, S.cell, b);
  c.textC('YEAR MAKE', (205 + 332) / 2, 234.8, S.cell, b);
  c.textC('REGISTRATION NO. / TENDER NO.', (332 + BOX.right) / 2, 234.8, S.cell, b);

  // Price table
  c.vline(MAIN_DIV, SEP.row3, SEP.bottom, 1);
  c.textC('(RM)', (VAL.x1 + VAL.x2) / 2, 258.8, S.label, b);
  for (const row of PRICE_ROWS) {
    if (row.label) c.text(row.label, LABEL_X, row.base, S.label, row.bold ? b : r);
    c.hline(VAL.x1, VAL.x2, row.line, row.thick ? 1.1 : 0.75);
  }
  c.text('Less :', LABEL_X, 527, S.label, r);
  c.text('NCD', LABEL_X + r.widthOfTextAtSize('Less : ', S.label), 527, S.label, b);
  c.text('%', 108, 527, S.label, b);

  // Finance
  c.text('Finance:-', 331.1, 272.4, 9.5, b);
  const fw = b.widthOfTextAtSize('Finance:-', 9.5);
  c.hline(331.1, 331.1 + fw, 274, 0.6);
  for (const row of FINANCE_ROWS) {
    c.text(row.label, 330, row.base, S.fin, r);
    c.text(':', COLON_R, row.base, S.fin, r);
    c.hline(FIN_LINE.x1, FIN_LINE.x2, row.line);
  }
  c.hline(MAIN_DIV, BOX.right, RIGHT_SPLIT, 1);

  // Acknowledgement
  c.text('The customer acknowledges the following upon', 341.2, 451.2, S.ack, r);
  c.text('signing the Vehicle Sales Order', 373.6, 464.3, S.ack, r);
  c.text('1.', 331.2, 494.8, S.ack, r);
  c.text('Subject to price increase.', 349.1, 494.8, S.ack, r);
  c.text('2.', 331.2, 522.7, S.ack, r);
  c.text('Estimate Delivery Period', 349.1, 522.7, S.ack, r);
  for (const y of BOXES.rows) {
    c.rect(BOXES.leftX, y, BOXES.w, BOXES.h);
    c.rect(BOXES.rightX, y, BOXES.w, BOXES.h);
  }
  c.text('1 - 2 mths', 352.3, 551.6, S.ack, r);
  c.text('2 - 3 mths', 460.6, 551.6, S.ack, r);
  c.text('3 - 4 mths', 352.3, 580.3, S.ack, r);
  c.hline(457.5, 533, 583);
  c.text('3.', 331.2, 607.3, S.ack, r);
  c.text('Selection of Registration Number', 349.1, 607.3, S.ack, r);
  c.text('Yes', 352.4, 635.3, S.ack, r);
  c.text('No', 460.8, 635.3, S.ack, r);

  // Bottom rule of the table
  c.hline(27, 540, SEP.bottom, 1.4);

  // Agreement
  c.text('Agreement :', 28.7, 668.4, 9.7, b);
  c.text('I/We have examined and hereby agree to purchase from you the above mentioned vehicle and extras at the prices shown above and on the', 30.7, 677.2, S.agree, b);
  c.text('terms and conditions on the reverse side.', 30.7, 688.6, S.agree, b);
  c.text('I/We hereby confirm this order to Lofty Ambition Sdn. Bhd. with the following deposit:-', 30.7, 700, S.agree, b);
  c.text('Amount', 30.8, 720.5, 8.5, b);
  c.text(':', COLON_L - 2, 720.5, 8.5, b);
  c.hline(116.6, 192.7, 722);
  c.text('Cash / Cheque No. :', 230.4, 716.3, S.agree, b);
  c.hline(305, 424, 721);

  // Signatures
  c.hline(27, 190, 754.5);
  c.text('Customer Signature', 30.6, 767.3, S.agree, b);
  c.text('Name :', 30.6, 778.7, 8.4, b);
  c.hline(328, 538.4, 752.7);
  c.text('Lofty Ambition Sdn. Bhd.', 331.1, 762, 9.1, b);
  c.text('( Hereinafter referred to as the Company)', 331.1, 774.6, 8.6, b);
}

function wrap(t: string, font: PDFFont, size: number, maxW: number): string[] {
  const words = t.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxW || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawValues(c: Canvas, v: VsoFields) {
  const { r, b } = c.f;
  const put = (t: string, x: number, base: number, maxW: number, size = S.value, font = r) =>
    t && c.text(t, x, base, c.fit(t, maxW, size, font), font, FILL);
  const putC = (t: string, cx: number, base: number, maxW: number, size = S.value) =>
    t && c.textC(t, cx, base, c.fit(t, maxW, size, r), r, FILL);
  const putR = (t: string, right: number, base: number, maxW: number, size = S.value, font = r) =>
    t && c.textR(t, right, base, c.fit(t, maxW, size, font), font, FILL);

  put(v.orderNo, 462, 114.2, 76, 10.4, b);
  put(v.soldTo, 123, 141.3, 184);
  put(v.icNo, 123, 158.5, 184);
  const addr = wrap(v.address, r, S.value, 222);
  put(addr[0] ?? '', 123, 175, 222);
  put(addr.slice(1).join(' '), 123, 191.6, 226);
  put(v.date, 434, 142.8, 98);
  put(v.companyNo, 434, 159.8, 98);
  put(v.soldBy, 434, 176.4, 98);

  putC(v.makeModel, (BOX.left + 307.6) / 2, 223, 270);
  putC(v.colour, (307.6 + BOX.right) / 2, 223, 225);
  putC(v.cubicCapacity, (BOX.left + 205) / 2, 246.8, 168);
  putC(v.yearMake, (205 + 332) / 2, 246.8, 122);
  putC(v.regNo, (332 + BOX.right) / 2, 246.8, 200);

  for (const row of PRICE_ROWS) {
    const t = v[row.field] as string;
    putR(t, VAL.x2 - 2, row.line - 2.3, VAL.x2 - VAL.x1 - 4, S.value, row.bold ? b : r);
  }
  put(v.extraLabel, LABEL_X, 328.9, 165, S.label);
  put(v.less1Label, 64, 371.6, 132, S.label);
  put(v.less2Label, 64, 384, 132, S.label);
  putR(v.ncdPct, 106, 527, 30, S.label);

  for (const row of FINANCE_ROWS) put(v[row.field] as string, FIN_LINE.x1 + 3, row.line - 2.3, FIN_LINE.x2 - FIN_LINE.x1 - 4);

  const boxAt: Record<DeliveryOption, [number, number]> = {
    '1-2': [BOXES.leftX, BOXES.rows[0]!],
    '2-3': [BOXES.rightX, BOXES.rows[0]!],
    '3-4': [BOXES.leftX, BOXES.rows[1]!],
    other: [BOXES.rightX, BOXES.rows[1]!],
  };
  if (v.delivery) {
    const [x, y] = boxAt[v.delivery];
    c.tick(x, y, BOXES.w, BOXES.h);
  }
  if (v.delivery === 'other') put(v.deliveryOther, 459, 581, 73, S.ack);
  if (v.regSelection) c.tick(v.regSelection === 'yes' ? BOXES.leftX : BOXES.rightX, BOXES.rows[2]!, BOXES.w, BOXES.h);

  put(v.amount, 120, 720, 70);
  put(v.chequeNo, 308, 719, 114);
  put(v.customerName, 30.6 + b.widthOfTextAtSize('Name : ', 8.4), 778.7, 160, 8.8);
}

export async function embedVsoFonts(doc: PDFDocument, fonts: VsoFonts): Promise<Fonts> {
  doc.registerFontkit(fontkit);
  return {
    r: await doc.embedFont(fonts.regular),
    b: await doc.embedFont(fonts.bold),
    tb: await doc.embedFont(StandardFonts.TimesRomanBold),
  };
}

/** Adds one VSO page (blank template when `values` is null) to `doc`. */
export async function addVsoPage(doc: PDFDocument, fonts: Fonts, values: VsoFields | null): Promise<void> {
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const c = new Canvas(page, fonts);
  drawTemplate(c);
  if (values) drawValues(c, values);
}

export async function buildVsoPdf(values: VsoFields | null, fonts: VsoFonts): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(values?.orderNo ? `VSO ${values.orderNo}` : 'Vehicle Sales Order');
  const f = await embedVsoFonts(doc, fonts);
  await addVsoPage(doc, f, values);
  return doc.save();
}
