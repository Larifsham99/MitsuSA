import { PDFDocument } from 'pdf-lib';
import { addVsoPage, embedVsoFonts } from './vsoPdf';
import { addFilledPdpa } from './pdpaPdf';
import { toPdpaFill, toVsoFields, type SalesOrderDraft } from './salesOrder';
import { CREDIT } from '@/core/brand';

export interface FormAssets {
  regular: ArrayBuffer;
  bold: ArrayBuffer;
  pdpa: ArrayBuffer;
}

let cached: Promise<FormAssets> | undefined;

/** Fonts and the dealer's PDPA notice ship with the app (precached, so this works offline). */
export function loadFormAssets(base = import.meta.env.BASE_URL): Promise<FormAssets> {
  const get = async (path: string) => {
    const res = await fetch(`${base}${path}`);
    if (!res.ok) throw new Error('Fail borang tidak dapat dimuatkan. Cuba lagi bila ada internet.');
    return res.arrayBuffer();
  };
  cached ??= Promise.all([get('fonts/form-sans-regular.ttf'), get('fonts/form-sans-bold.ttf'), get('forms/pdpa-notice.pdf')])
    .then(([regular, bold, pdpa]) => ({ regular, bold, pdpa }))
    .catch((e) => { cached = undefined; throw e; });
  return cached;
}

export type FormPart = 'all' | 'vso' | 'pdpa';

/** One PDF: page 1 = Vehicle Sales Order, pages 2–4 = PDPA notice (each part can also be printed alone). */
export async function buildSalesOrderPdf(order: SalesOrderDraft, assets: FormAssets, part: FormPart = 'all'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const name = order.buyer.name.trim() || 'Pelanggan';
  doc.setTitle(part === 'pdpa' ? `PDPA – ${name}` : `Vehicle Sales Order – ${name}`);
  doc.setCreator(`MitsuSA – ${CREDIT}`);
  if (part !== 'pdpa') {
    const fonts = await embedVsoFonts(doc, { regular: assets.regular, bold: assets.bold });
    await addVsoPage(doc, fonts, toVsoFields(order));
  }
  if (part !== 'vso') await addFilledPdpa(doc, assets.pdpa.slice(0), toPdpaFill(order), assets.regular);
  return doc.save();
}

export function salesOrderFileName(order: SalesOrderDraft, part: FormPart = 'all'): string {
  const who = (order.buyer.name.trim() || 'Pelanggan').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40);
  const prefix = part === 'pdpa' ? 'PDPA' : part === 'vso' ? 'VSO' : 'VSO-PDPA';
  return `${prefix}-${who}${order.orderNo.trim() ? `-${order.orderNo.trim().replace(/[^\w-]+/g, '')}` : ''}.pdf`;
}
