import type { TemplateCategory } from '@/core/db/types';

/** Starting templates only — fully editable/deletable in "Template WhatsApp". */
/** `since`: template-set version that introduced it (existing users receive newer ones once). */
export const DEFAULT_TEMPLATES: { name: string; category: TemplateCategory; body: string; since?: number }[] = [
  {
    name: 'Salam perkenalan',
    category: 'greeting',
    body: '{{salam}} {{nama}}, saya {{sa_nama}} dari {{dealer}}. Terima kasih atas minat anda terhadap Mitsubishi {{model}}. Jika ada sebarang pertanyaan, boleh terus WhatsApp saya di nombor ini. 😊',
  },
  {
    name: 'Borang maklumat pelanggan',
    category: 'documents',
    since: 2,
    body: '{{salam}} {{nama}}, untuk memudahkan urusan, mohon isi borang ringkas ini (kira-kira 2 minit). Selepas tekan "Hantar", maklumat akan sampai terus kepada saya melalui WhatsApp:\n\n{{pautan_borang}}\n\nTerima kasih! – {{sa_nama}}',
  },
  {
    name: 'Follow-up selepas lawatan',
    category: 'follow_up',
    body: '{{salam}} {{nama}}, {{sa_nama}} di sini. Sekadar follow-up tentang {{model}} yang kita bincangkan. Ada apa-apa yang saya boleh bantu? Saya boleh aturkan test drive pada masa yang sesuai untuk anda.',
  },
  {
    name: 'Peringatan temujanji',
    category: 'follow_up',
    body: '{{salam}} {{nama}}, peringatan untuk temujanji kita pada {{tarikh_followup}} di {{dealer}} {{cawangan}}. Jumpa nanti! – {{sa_nama}}',
  },
  {
    name: 'Anggaran ansuran',
    category: 'quotation',
    body: [
      '{{salam}} {{nama}}, berikut anggaran pakej untuk *{{model}} {{varian}}*:',
      '',
      '• Harga OTR: {{harga}}',
      '• Deposit: {{deposit}}',
      '• Jumlah pinjaman: {{pinjaman}}',
      '• Tempoh: {{tempoh}}',
      '• Kadar: {{kadar}}',
      '• *Ansuran bulanan: {{ansuran}}*',
      '',
      '_Anggaran sahaja, tertakluk kepada kelulusan bank dan harga semasa._',
      '',
      '{{sa_nama}}',
      '{{sa_telefon}}',
    ].join('\n'),
  },
  {
    name: 'Senarai dokumen loan',
    category: 'documents',
    body: [
      '{{salam}} {{nama}}, untuk permohonan loan, mohon sediakan dokumen berikut:',
      '',
      '1. Salinan MyKad (depan & belakang)',
      '2. Salinan lesen memandu',
      '3. Slip gaji 3 bulan terkini',
      '4. Penyata bank 3 bulan terkini',
      '5. Borang EA / BE terkini',
      '6. Surat pengesahan majikan (jika ada)',
      '',
      'Boleh hantar gambar yang jelas melalui WhatsApp. Terima kasih! – {{sa_nama}}',
    ].join('\n'),
  },
  {
    name: 'Loan diluluskan',
    category: 'loan',
    body: 'Tahniah {{nama}}! 🎉 Permohonan loan untuk {{model}} anda telah diluluskan oleh {{bank}}. Ansuran bulanan {{ansuran}} untuk {{tempoh}}. Saya akan hubungi anda untuk urusan seterusnya. – {{sa_nama}}',
  },
  {
    name: 'Terima kasih – penyerahan',
    category: 'delivery',
    body: 'Terima kasih {{nama}} kerana memilih Mitsubishi {{model}}! Semoga perjalanan anda selamat dan menyeronokkan. Jika perlukan bantuan servis atau ada rakan yang berminat, saya sedia membantu. – {{sa_nama}}, {{sa_telefon}}',
  },
];
