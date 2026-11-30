/**
 * Dealer's PDPA Privacy Notice — filled by drawing on top of the ORIGINAL PDF (nothing in it is changed or moved).
 * Coordinates are PDF points from the BOTTOM of the page, read from the notice's own vector boxes.
 *
 * This file must stay free of app imports: it is also run directly by Node to produce preview renders.
 */
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';


export interface PdpaFill {
  buyerType: 'individual' | 'corporate';
  /** Indexes 0–7, in the order the notice lists the purposes (see pdpaPurposes.ts). */
  purposes: number[];
  date: string;
  /** Customer (or authorised signatory) name. */
  name: string;
  /** Company name — printed under the signatory for corporate buyers. */
  companyName?: string;
  /** NRIC, or the company registration number for corporate buyers. */
  idNumber: string;
}

const FILL = rgb(0.05, 0.12, 0.45);

/** Bottom y of each "(   )" highlight box; ticks are centred between the brackets (x 136.1–148.6). */
const PURPOSE_BOXES = {
  english: { page: 1, ys: [171.5, 145.46, 132.5, 119.42, 93.504, 80.424, 67.464, 54.48] },
  malay: { page: 2, ys: [628.42, 589.42, 576.46, 563.38, 537.43, 524.35, 511.39, 498.43] },
};
const BRACKET_CX = 142.35;
const BUYER_BOX = { individual: { page: 1, x: 58.7, y: 304.36 }, corporate: { page: 2, x: 58.7, y: 412.8 } };
const BOX_W = 11.5;
const BOX_H = 10;
/** Signature table row (page 3): columns Date / Name / NRIC / Signature. */
const TABLE = { top: 204.14, bottom: 138.74, cols: [[57.26, 158.66], [159.26, 283.97], [284.57, 422.62]] as const };

function tick(page: PDFPage, cx: number, cy: number, s: number) {
  const p = (fx: number, fy: number) => ({ x: cx + s * fx, y: cy + s * fy });
  page.drawLine({ start: p(-0.45, 0.02), end: p(-0.12, -0.38), thickness: 1.4, color: FILL });
  page.drawLine({ start: p(-0.12, -0.38), end: p(0.5, 0.48), thickness: 1.4, color: FILL });
}

function fitSize(font: PDFFont, t: string, maxW: number, size: number): number {
  const w = font.widthOfTextAtSize(t, size);
  return w <= maxW ? size : Math.max(6, (size * maxW) / w);
}

function centred(page: PDFPage, font: PDFFont, t: string, [x1, x2]: readonly [number, number], y: number, size: number) {
  if (!t) return;
  const s = fitSize(font, t, x2 - x1 - 6, size);
  page.drawText(t, { x: (x1 + x2) / 2 - font.widthOfTextAtSize(t, s) / 2, y, size: s, font, color: FILL });
}

/** Copies the notice into `out` with the ticks and the signature-table row drawn on top. */
export async function addFilledPdpa(out: PDFDocument, template: Uint8Array | ArrayBuffer, f: PdpaFill, fontBytes: Uint8Array | ArrayBuffer): Promise<void> {
  const src = await PDFDocument.load(template);
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  out.registerFontkit(fontkit);
  const font = await out.embedFont(fontBytes);

  const box = BUYER_BOX[f.buyerType];
  tick(pages[box.page]!, box.x + BOX_W / 2, box.y + BOX_H / 2, 10);

  const chosen = new Set(f.purposes.filter((i) => Number.isInteger(i) && i >= 0 && i < PURPOSE_BOXES.english.ys.length));
  for (const list of [PURPOSE_BOXES.english, PURPOSE_BOXES.malay]) {
    list.ys.forEach((y, i) => { if (chosen.has(i)) tick(pages[list.page]!, BRACKET_CX, y + 5.8, 9); });
  }

  const p3 = pages[2]!;
  const mid = (TABLE.top + TABLE.bottom) / 2;
  centred(p3, font, f.date, TABLE.cols[0], mid - 3, 10);
  if (f.buyerType === 'corporate' && f.companyName) {
    centred(p3, font, f.name, TABLE.cols[1], mid + 3, 10);
    centred(p3, font, f.companyName, TABLE.cols[1], mid - 9, 8.5);
  } else {
    centred(p3, font, f.name, TABLE.cols[1], mid - 3, 10);
  }
  centred(p3, font, f.idNumber, TABLE.cols[2], mid - 3, 10);
}

export async function buildPdpaPdf(template: Uint8Array | ArrayBuffer, f: PdpaFill, fontBytes: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  await addFilledPdpa(out, template, f, fontBytes);
  return out.save();
}
