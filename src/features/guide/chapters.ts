import {
  Calculator, CalendarCheck, Car, CheckCircle2, Cloud, DatabaseBackup, FileCheck2, FileDown, MessageCircle, Settings, UserPlus, Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface GuideAction { label: string; to: string }
export interface GuideChapter {
  id: string;
  title: string;
  icon: LucideIcon;
  /** One line: when you use this. */
  when: string;
  steps: string[];
  tip?: string;
  actions: GuideAction[];
}

/**
 * The SA journey, in order. Button labels in the steps are quoted exactly as they appear in the app
 * (a test checks the linked routes exist).
 */
export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'setup',
    title: 'Persediaan awal (sekali sahaja)',
    icon: Settings,
    when: 'Hari pertama guna MitsuSA.',
    steps: [
      'Simpan **kod pemulihan** yang dipaparkan semasa cipta PIN di tempat selamat (bukan dalam telefon ini sahaja). Tanpa kod ini, data tidak boleh dipulihkan jika lupa PIN atau tukar telefon.',
      'Buka **Tetapan → Profil Sales Advisor**: isi nama, no. telefon, pengedar dan cawangan, kemudian tekan "Simpan profil". Maklumat ini keluar dalam sebut harga PDF dan mesej WhatsApp.',
      'Di **Tetapan → Data contoh**, tekan "Muat katalog Xforce, Xpander & Triton". Semak harga di Katalog dan ubah jika senarai harga pengedar berbeza.',
      'Di **Lagi → Bank & kadar**, tambah bank yang anda biasa guna dan kadar faedah semasa (tekan "Bank", kemudian "Tambah kadar").',
      'Di **Tetapan → Kewangan & loan**, tetapkan deposit lalai dan "Komisen lalai per unit".',
    ],
    tip: 'Pasang app ke skrin utama telefon ("Add to Home Screen") supaya ia dibuka seperti aplikasi biasa dan data lebih selamat daripada dipadam browser.',
    actions: [{ label: 'Buka Tetapan', to: '/settings' }, { label: 'Buka Katalog', to: '/vehicles' }, { label: 'Bank & kadar', to: '/banks' }],
  },
  {
    id: 'new-lead',
    title: '1. Dapat lead baharu',
    icon: UserPlus,
    when: 'Pelanggan walk-in, mesej Facebook/TikTok, atau rujukan kawan.',
    steps: [
      'Pergi ke **Pelanggan** dan tekan "Tambah".',
      'Isi **nama** dan **no. telefon** (wajib). Jika nombor sudah wujud, app akan beri amaran supaya tiada rekod berganda.',
      'Pilih **Sumber lead** (cth: Walk-in, Facebook) – ini digunakan dalam Analitik untuk tahu sumber mana paling banyak jadi jualan.',
      'Pilih **Model diminati** dan **Varian** jika sudah tahu. Status biarkan "Lead".',
      'Isi pekerjaan & pendapatan jika ada – app akan kira nisbah ansuran berbanding pendapatan nanti.',
      'Tekan "Simpan". Semua maklumat peribadi (nama, telefon, IC) dienkrip dalam telefon.',
    ],
    tip: 'Tak sempat isi semua? Cukup nama + telefon dahulu. Lengkapkan kemudian dengan butang "Edit".',
    actions: [{ label: 'Tambah pelanggan', to: '/customers/new' }],
  },
  {
    id: 'first-contact',
    title: '2. Hubungi pelanggan & jadualkan follow-up',
    icon: MessageCircle,
    when: 'Sejurus selepas dapat lead.',
    steps: [
      'Dalam profil pelanggan, tekan "WhatsApp". Pilih template "Salam perkenalan" – nama pelanggan, nama anda dan model diisi automatik.',
      'Baca dan edit mesej jika perlu, kemudian tekan "Buka WhatsApp". Mesej siap ditaip dalam WhatsApp – anda hanya tekan hantar.',
      'Selepas bercakap, tulis catatan di kad **Aktiviti** (pilih Catatan / Panggilan / Pertemuan) dan tekan "Simpan".',
      'Di kad **Follow-up**, tekan "Jadualkan": pilih jenis (cth: Panggilan), tarikh (Esok / 3 hari / 1 minggu) dan nota ringkas.',
    ],
    tip: 'Setiap lead patut ada sekurang-kurangnya satu follow-up. Lead tanpa follow-up cepat jadi sejuk.',
    actions: [{ label: 'Senarai pelanggan', to: '/customers' }, { label: 'Template WhatsApp', to: '/templates' }],
  },
  {
    id: 'quote',
    title: '3. Pelanggan tanya harga & ansuran',
    icon: Calculator,
    when: 'Pelanggan mahu tahu bayaran bulanan.',
    steps: [
      'Dalam profil pelanggan, tekan "Kira loan" (kad Senario loan). Harga varian yang diminati diisi automatik.',
      'Masukkan **diskaun** (jika ada), **deposit** (dalam % atau RM), **tempoh** dan **kadar** – atau pilih terus kadar bank dari "Atau pilih kadar bank".',
      'Lihat **Ansuran bulanan**, jumlah faedah dan **EIR** (kadar sebenar setara reducing balance – wajib dimaklumkan kepada pelanggan).',
      'Tab **Banding Bank**: lihat bank mana paling murah untuk pakej ini. Bank yang tak layak (margin/tempoh) ditanda dengan sebab.',
      'Tab **Bajet**: jika pelanggan kata “saya mampu RM1,200 sebulan”, masukkan bajet itu untuk dapat pinjaman maksimum & deposit yang diperlukan.',
      'Tekan "Simpan senario" supaya angka ini tersimpan dalam profil pelanggan.',
    ],
    tip: 'Senario disimpan sebagai rekod tetap – jika kadar bank berubah esok, angka yang sudah diberi kepada pelanggan tidak berubah.',
    actions: [{ label: 'Buka kalkulator', to: '/loan' }, { label: 'Banding Bank', to: '/loan?tab=compare' }],
  },
  {
    id: 'send-quote',
    title: '4. Hantar sebut harga',
    icon: FileDown,
    when: 'Selepas pelanggan setuju dengan pakej.',
    steps: [
      'Dalam kalkulator, tekan "Sebut harga PDF" – PDF dengan nombor sebut harga (cth: Q2026-0001) akan dimuat turun / dikongsi.',
      'Atau dari profil pelanggan, tekan ikon PDF pada senario yang disimpan.',
      'Untuk ringkasan cepat, tekan "WhatsApp" di kalkulator – template "Anggaran ansuran" diisi dengan harga, deposit, tempoh dan ansuran.',
      'Setiap sebut harga direkod dalam timeline pelanggan.',
    ],
    tip: 'Tempoh sah laku dan teks penafian sebut harga boleh diubah di Tetapan → Kewangan & loan.',
    actions: [{ label: 'Buka kalkulator', to: '/loan' }],
  },
  {
    id: 'follow-up',
    title: '5. Follow-up harian',
    icon: CalendarCheck,
    when: 'Setiap pagi – rutin paling penting.',
    steps: [
      'Buka **Follow-up** (menu bawah). Tab "Perlu tindakan" menunjukkan yang tertunggak (merah) dan hari ini.',
      'Untuk setiap satu: tekan "Call" atau "WhatsApp" untuk hubungi pelanggan.',
      'Tekan "Selesai", tulis hasilnya (cth: "Setuju test drive Sabtu") dan tandakan "Jadualkan follow-up seterusnya" jika perlu.',
      'Belum sempat? Tekan ⋮ untuk tunda ke Esok / 3 hari / 1 minggu.',
      'Kemas kini **Status jualan** pelanggan bila berubah: Lead → Prospek → Booking.',
    ],
    tip: 'Dashboard menunjukkan berapa follow-up perlu tindakan hari ini sebaik sahaja app dibuka.',
    actions: [{ label: 'Buka Follow-up', to: '/followups' }, { label: 'Dashboard', to: '/' }],
  },
  {
    id: 'loan-application',
    title: '6. Pelanggan booking – mohon loan',
    icon: FileCheck2,
    when: 'Selepas booking, bila menghantar permohonan ke bank.',
    steps: [
      'Dalam profil pelanggan, tekan "Mohon loan". Pilih senario (jumlah & tempoh diisi automatik), bank, dan senarai semak dokumen (cth: Makan gaji).',
      'Isi nama & telefon pegawai bank jika ada. Simpan sebagai "Dihantar" – status pelanggan bertukar ke "Loan Dihantar" secara automatik.',
      'Di kad **Dokumen**, tekan "Muat naik" pada setiap jenis dokumen (MyKad, slip gaji, dll). Gambar besar dimampatkan dan semua fail dienkrip.',
      'Buka dokumen dan tekan "Kongsi" untuk hantar terus ke WhatsApp / e-mel pegawai bank.',
      'Hantar ke beberapa bank? Tekan "Mohon loan" sekali lagi untuk setiap bank.',
    ],
    tip: 'Loan Tracker menanda permohonan yang menunggu lebih 7 hari – masa untuk hubungi pegawai bank.',
    actions: [{ label: 'Buka Loan Tracker', to: '/applications' }],
  },
  {
    id: 'approval',
    title: '7. Keputusan bank & penyerahan kereta',
    icon: CheckCircle2,
    when: 'Bank beri keputusan, kemudian hari penyerahan.',
    steps: [
      'Dalam Loan Tracker, buka permohonan dan tekan "Lulus". Masukkan jumlah, kadar dan tempoh yang diluluskan – ansuran sebenar dikira automatik.',
      'Jika bank minta dokumen tambahan, tekan "Tunggu dokumen" dan tulis apa yang diminta. Jika ditolak, tekan "Ditolak" dengan sebab.',
      'Status pelanggan bertukar ke "Loan Lulus" secara automatik. Hantar WhatsApp template "Loan diluluskan".',
      'Pada hari penyerahan, tukar **Status jualan** pelanggan ke "Diserahkan". Komisen direkod automatik.',
      'Hantar template "Terima kasih – penyerahan" dan jadualkan follow-up selepas jualan (cth: 1 minggu untuk tanya pengalaman).',
    ],
    actions: [{ label: 'Loan Tracker', to: '/applications' }],
  },
  {
    id: 'after-sale',
    title: '8. Komisen & prestasi jualan',
    icon: Wallet,
    when: 'Hujung bulan.',
    steps: [
      'Buka **Lagi → Komisen**. Setiap unit yang diserahkan ada rekod komisen. Ubah jumlah jika unit tertentu berbeza.',
      'Tandakan kotak bila komisen sudah diterima – ringkasan "Belum terima" membantu anda tuntut yang tertunggak.',
      'Buka **Lagi → Analitik** untuk lihat jualan sebulan, model paling laris, sumber lead terbaik dan kadar lulus setiap bank.',
    ],
    tip: 'Analitik membantu tentukan di mana patut tumpukan usaha – contohnya sumber lead dengan kadar jualan tertinggi.',
    actions: [{ label: 'Komisen', to: '/commissions' }, { label: 'Analitik', to: '/analytics' }],
  },
  {
    id: 'weekly',
    title: '9. Rutin mingguan: backup & kemas kini',
    icon: DatabaseBackup,
    when: 'Sekali seminggu (app akan ingatkan anda).',
    steps: [
      'Pergi ke **Tetapan → Backup & pulih** dan tekan "Buat backup sekarang". Simpan fail .mitsusa di Google Drive atau e-mel kepada diri sendiri.',
      'Untuk pulihkan (telefon baharu): pada skrin pertama app tekan "Telefon baharu? Pulihkan daripada backup", pilih fail dan masukkan **kod pemulihan**.',
      'Kemas kini harga di **Katalog** ("Kemas kini harga") dan kadar di **Bank & kadar** bila ada pekeliling baharu. Harga lama disimpan sebagai sejarah.',
    ],
    tip: 'Fail backup dienkrip sepenuhnya – selamat disimpan di Google Drive. Tanpa kod pemulihan, ia tidak boleh dibuka.',
    actions: [{ label: 'Backup sekarang', to: '/settings' }, { label: 'Katalog', to: '/vehicles' }],
  },
  {
    id: 'multi-device',
    title: 'Guna di beberapa peranti (telefon, tablet, laptop)',
    icon: Cloud,
    when: 'Mahu data yang sama di lebih daripada satu peranti.',
    steps: [
      'Sekali sahaja: dapatkan **Google Client ID** percuma – ikut langkah dalam **Tetapan → Sync beberapa peranti**.',
      'Pada peranti utama: tampal Client ID, tekan "Sambung Google Drive" dan log masuk Google. Data dihantar ke folder tersembunyi Google Drive anda dalam bentuk **terenkrip**.',
      'Pada peranti ke-2 / ke-3: buka MitsuSA, pada skrin pertama tekan "Peranti ke-2/3? Sediakan dari Google Drive", log masuk Google, masukkan **kod pemulihan** dan cipta PIN untuk peranti itu.',
      'Selepas itu sync berlaku **automatik** bila ada perubahan dan bila app ditutup. Ikon awan di bahagian atas menunjukkan status – ketik untuk sync segera.',
      'Selepas kira-kira 1 jam, Google memerlukan log masuk semula: ikon awan bertanda kuning – ketik sekali sahaja.',
      'Tersilap sediakan peranti dengan PIN baharu (bukan dari Google Drive)? App akan memaparkan skrin **"Data Google Drive dari peranti lain"** – pilih "Guna data dari Google Drive" (masukkan kod pemulihan peranti pertama) atau "Guna data peranti ini".',
    ],
    tip: 'Jika rekod yang sama diedit di dua peranti sebelum sempat sync, suntingan yang terkini disimpan. Jika satu peranti memadam dan satu lagi mengedit, suntingan dikekalkan supaya tiada kerja hilang.',
    actions: [{ label: 'Tetapan Sync', to: '/settings' }],
  },
  {
    id: 'terms',
    title: 'Istilah penting',
    icon: Car,
    when: 'Rujukan bila pelanggan bertanya.',
    steps: [
      '**Kadar flat (sewa beli)**: faedah dikira atas jumlah pinjaman asal untuk seluruh tempoh. Pinjaman × kadar × tahun.',
      '**EIR**: kadar setara jika dikira secara reducing balance. Sentiasa lebih tinggi daripada kadar flat – inilah kos sebenar pinjaman.',
      '**Reducing balance**: faedah dikira atas baki pinjaman yang berkurang setiap bulan.',
      '**Margin pembiayaan**: peratus harga (selepas diskaun) yang dibiayai bank. Cth: deposit 10% = margin 90%.',
      '**Rule of 78**: cara faedah flat diagihkan – lebih banyak faedah dibayar pada awal tempoh. Digunakan untuk kira rebat penyelesaian awal.',
      '**Nisbah ansuran ÷ pendapatan**: anggaran kemampuan. Bukan DSR penuh – bank juga kira komitmen lain pelanggan.',
    ],
    actions: [{ label: 'Cuba di kalkulator', to: '/loan' }],
  },
];

export const GUIDE_PROGRESS_KEY = 'guideDone';
export const GUIDE_DISMISSED_KEY = 'guideDismissed';
