/** Kept separate from the PDF code so the public customer form stays small (no pdf-lib). */
/** The eight purposes listed under "(Please tick as appropriate)", in order (Malay wording for the app). */
export const PDPA_PURPOSES = [
  'Menjawab pertanyaan & memproses transaksi (termasuk pinjaman / tukar-beli)',
  'Mengemas kini data sedia ada',
  'Pematuhan peraturan & undang-undang',
  'Maklumkan produk, promosi, tawaran, berita & acara',
  'Meningkatkan kualiti produk & perkhidmatan',
  'Analisis data, pemprosesan jualan & pengurusan pelanggan',
  'Komunikasi pemasaran, penyelidikan & analisis',
  'Urusan tuntutan insurans & waranti',
] as const;
