# MitsuSA – Personal Mitsubishi Sales Assistant

Dibangunkan oleh **MAWAR IKHLAS DIGITAL**.

Aplikasi PWA *offline-first* untuk Sales Advisor: CRM pelanggan, katalog kenderaan, dan (fasa seterusnya) kalkulator loan, WhatsApp assistant, loan tracker, sebut harga PDF, komisen dan analitik.

## Status fasa

| Fasa | Skop | Status |
|---|---|---|
| 0 | Scaffold, design system, DB + migration, PWA, ujian | ✅ |
| 1 | PIN + enkripsi, Dashboard, CRM, Katalog Kenderaan, Tetapan asas | ✅ |
| 2 | Calculation engine (flat / reducing / EIR), reverse calc, bank comparison, senario loan | ✅ |
| 3 | WhatsApp assistant (template + composer), follow-up manager | ✅ |
| 4A | Loan tracker, document manager | ✅ |
| 4B | Sebut harga PDF, komisen (versi ringkas) | ✅ |
| 5 | Backup/restore terenkrip, analitik, ujian offline penuh, ujian prestasi, error boundary | ✅ |

## Arahan

```bash
npm install
npm run dev        # pembangunan
npm test           # unit + integrasi (Vitest)
npm run e2e        # end-to-end (Playwright, build + preview)
npm run build      # build produksi (dist/)
npm run icons      # jana semula ikon PWA daripada public/icons/icon.svg
```

## Deploy (GitHub Pages)
Aliran kerja `.github/workflows/deploy.yml` menjalankan ujian unit, membina app dan menerbitkannya setiap kali kod di-push ke branch utama.
Persediaan sekali sahaja: **Settings → Pages → Source: GitHub Actions**. URL: `https://larifsham99.github.io/MitsuSA/`.

## Seni bina

```
src/
  app/              AppShell, routes (HashRouter – sesuai mana-mana static host), UpdatePrompt
  components/ui/    Button, Card, Field, MoneyField, Dialog, ConfirmProvider, Toast, States…
  core/
    crypto/         Web Crypto: AES-GCM 256, PBKDF2-SHA256 (600k)
    security/       pinLock.ts – PIN pilihan; vault.ts – format lama (untuk penukaran)
    legacy/         penukaran sekali sahaja daripada format berenkripsi lama
    db/             Dexie schema + migrations, types, decrypt cache
    finance/loan.ts SATU enjin pengiraan loan (flat HP, reducing, EIR, Rule of 78, reverse)
    money.ts        semua wang = integer SEN
    validation.ts   telefon MY, MyKad, e-mel
    format.ts       tarikh (ms-MY)
  features/
    customers/  vehicles/  dashboard/  settings/  security/
```

### Prinsip data
- **Satu sumber data**: semua modul baca/tulis melalui `*Repo.ts`; UI guna `useLiveQuery` supaya semua skrin sentiasa segerak.
- **Wang dalam sen** (integer) – tiada ralat float.
- **Tiada hardcode** harga/kadar: harga kenderaan disimpan sebagai sejarah (`effectiveFrom`) per wilayah; sumber lead, segmen, wilayah lalai dan auto-lock boleh diubah di Tetapan.
- **Migrations**: jangan ubah versi schema yang sudah dikeluarkan – tambah `version(n)` baharu dalam `core/db/db.ts`.

### Enjin pengiraan loan (`core/finance/loan.ts`)
- **Flat (sewa beli)**: faedah = pinjaman × kadar × tahun; ansuran = jumlah ÷ bulan. Bayaran terakhir menyerap pembundaran supaya jumlah tepat.
- **Reducing balance**: anuiti bulanan (kadar/12); jadual amortisasi sebenar, baki akhir = 0.
- **EIR**: kadar reducing setara (Newton-Raphson + bisection), dipaparkan untuk setiap pengiraan.
- **Penyelesaian awal**: flat guna rebat Rule of 78 (formula Akta Sewa Beli), reducing guna baki prinsipal. Anggaran sahaja.
- **Reverse**: bajet ansuran → pinjaman maksimum (ansuran selepas pembundaran tidak melebihi bajet) → deposit diperlukan.
- **Banding bank**: kadar terkini setiap bank (ikut label, tarikh berkuat kuasa, keadaan kenderaan, julat tempoh); semak had tempoh & margin.
- Nilai rujukan ujian disahkan secara bebas (formula buku teks + Python). Contoh sebut harga bank sebenar akan ditambah sebagai ujian tambahan.
- Senario disimpan sebagai **snapshot** – perubahan kadar kemudian tidak mengubah sebut harga yang sudah diberi.

### WhatsApp & follow-up (Fasa 3)
- **Follow-up** ialah rekod tersendiri (jenis, tarikh, nota/hasil terenkrip, status). `customers.nextFollowUpAt` dikemas kini automatik = follow-up tertunda terawal (untuk senarai & susunan).
- Migration v2→v3 menukar tarikh follow-up lama kepada rekod follow-up.
- **Template** guna `{{pembolehubah}}` (nama, model, ansuran, nama SA, dll.). Nilai loan datang daripada enjin pengiraan / senario yang disimpan. Maklumat yang tiada dipaparkan sebagai `[nama]` dengan amaran.
- Mesej dibuka melalui `https://wa.me/<no>?text=…` – percuma, tiada API. Setiap mesej direkod dalam timeline pelanggan.
- Template lalai hanya titik mula – boleh diedit, dipadam, dan dipulihkan.

### Loan Tracker & dokumen (Fasa 4A)
- Satu pelanggan boleh ada beberapa permohonan (pelbagai bank). Status: Draf → Dihantar → Tunggu dokumen → Lulus / Ditolak / Dibatalkan, dengan sejarah penuh dan bilangan hari menunggu (> 7 hari ditanda).
- Status pelanggan dikemas kini **ke hadapan sahaja** secara automatik (Loan Dihantar, Loan Lulus); tidak pernah mengubah pelanggan Diserahkan / Tidak Jadi.
- **Dokumen**: gambar/PDF (maks 10 MB). Gambar besar dimampatkan (maks 2000px). Pratonton, muat turun dan kongsi (Web Share).
- Senarai semak dokumen & jenis dokumen boleh diubah di Tetapan.
- ⚠️ Jangan guna Dexie `modify()`/`update()` pada jadual `documents` – ia merosakkan `ArrayBuffer` (ada ujian regresi). Guna `patchDocuments()`.
- ⚠️ Jangan panggil Web Crypto di dalam transaksi Dexie – enkrip dahulu, kemudian tulis (jika tidak: `PrematureCommitError`).

### Sebut harga & komisen (Fasa 4B – versi ringkas)
- **Sebut harga PDF** (jsPDF, dimuat hanya bila diperlukan): dari kalkulator atau senario yang disimpan. Nombor berturutan setiap tahun (Q2026-0001). Tempoh sah laku & teks penafian boleh diubah di Tetapan. Setiap PDF direkod dalam timeline pelanggan.
- **Komisen**: satu jumlah lalai per unit (Tetapan). Rekod dicipta automatik bila pelanggan ditanda *Diserahkan* (sekali sahaja), boleh diubah jumlah setiap unit, ditanda *Diterima*. Ringkasan bulanan.
- Ciri lanjutan (bonus sasaran, peratus, ikut model) sengaja belum dibina – tambah bila perlu.

### Borang VSO & PDPA pengedar
- `features/salesOrder/vsoPdf.ts` melukis semula borang *Vehicle Sales Order* pengedar sebagai vektor (kedudukan & saiz tulisan diukur daripada borang asal; fon Carlito – sama metrik dengan Calibri – dinamakan semula "MitsuSA Form Sans" mengikut lesen OFL, `public/fonts/`).
- `pdpaPdf.ts` menanda terus di atas PDF *Privacy Notice* asal (`public/forms/pdpa-notice.pdf`) – kandungannya tidak diubah.
- Data disimpan dalam jadual `salesOrders` (DB v6, ikut sync & backup). Jumlah (Total Retail, OTR, Balance) sentiasa dikira semula, tidak disimpan. Butiran pembeli & PDPA turut dikemas kini dalam rekod pelanggan.
- Pratonton tanpa pelayar: `node --experimental-strip-types` boleh menjalankan `vsoPdf.ts`/`pdpaPdf.ts` terus (tiada import app).

### Keselamatan (mod ringkas)
- Data disimpan **tanpa enkripsi** dalam peranti (IndexedDB) – tiada PIN wajib, tiada kod pemulihan.
- **PIN pilihan** (kunci skrin sahaja, dimatikan secara lalai): hanya hash PBKDF2 PIN disimpan; percubaan salah dihadkan. Lupa PIN → sahkan dengan log masuk Google (jika sync aktif).
- Sync Google Drive dilindungi oleh akaun Google (folder appDataFolder tersembunyi). Fail backup boleh dipulihkan tanpa kata laluan – simpan di tempat peribadi.
- **Penukaran daripada versi berenkripsi lama**: masukkan PIN lama (atau kod pemulihan) sekali; semua rekod ditukar (boleh disambung semula jika terganggu). Kunci lama disimpan supaya fail sync/backup lama masih boleh dibaca dan dinaik taraf.
- ⚠️ Pastikan telefon sendiri berkunci. Data peribadi pelanggan (IC, pendapatan, dokumen) tertakluk kepada PDPA.

### Backup & pulih (Fasa 5)
- Fail `.mitsusa` (binari "MITSUSA2"): pengepala + data (gzip) + dokumen. Mengandungi maklumat peribadi pelanggan – simpan di tempat peribadi.
- Restore tanpa kata laluan. Fail backup format lama ("MITSUSA1", berenkripsi) masih boleh dipulihkan dengan kod pemulihan lama dan ditukar automatik.
- Backup versi schema lama dipulihkan pada versi asalnya, kemudian migration biasa dijalankan.
- Fail diperiksa sepenuhnya (termasuk setiap dokumen) SEBELUM data sedia ada dipadam.
- Peringatan di Dashboard jika tiada backup dalam 7 hari. Tarikh backup direkod hanya selepas fail benar-benar disimpan/dikongsi.

### Sync beberapa peranti (Google Drive)
- Satu SA, beberapa peranti. Fail sync dalam **appDataFolder** Google Drive (folder tersembunyi; skop `drive.appdata` – app tidak nampak fail lain).
- Dokumen disimpan sebagai fail berasingan supaya tidak dimuat naik semula setiap kali. Fail sync format lama (berenkripsi) dibaca dan dinaik taraf secara automatik.
- **Penggabungan tiga hala** per rekod: setiap tulisan dicap `_m` oleh middleware Dexie; "base" tempatan (keadaan selepas sync terakhir) mengesan pemadaman tanpa tombstone. Suntingan terkini menang; suntingan menang ke atas pemadaman serentak.
- Peranti baharu: log masuk Google sahaja. Fail Drive yang hilang tidak pernah menyebabkan data tempatan dipadam.
- Log masuk: Google Identity Services (tanpa pelayan). Token ~1 jam dalam memori sahaja; selepas itu satu ketikan untuk log masuk semula.
- Persediaan: Google Cloud Console → enable Drive API → OAuth consent (External, test user) → OAuth client (Web, origin `https://larifsham99.github.io`) → tampal Client ID di Tetapan. Boleh juga ditetapkan semasa build dengan `VITE_GOOGLE_CLIENT_ID`.

### Analitik
- 12 bulan: lead baharu, unit dijual, kadar penutupan, kadar lulus loan, jualan ikut model, prestasi sumber lead, permohonan ikut bank. Hanya medan bukan-sensitif digunakan (tiada nyahsulit).

### Prestasi (diukur: 1,000 pelanggan, CPU 4× perlahan)
Restore 0.9s · buka kunci + dashboard 0.9s · senarai pelanggan 1.4s · carian 0.3s · analitik 0.8s.

## Panduan ringkas penggunaan harian

> Panduan penuh langkah demi langkah ada **di dalam app**: Lagi → Panduan (11 bab, dengan butang terus ke setiap skrin dan penjejak kemajuan).

1. **Pagi**: buka *Follow-up* → selesaikan yang tertunggak (Call / WhatsApp / Selesai).
2. **Lead baharu**: *Pelanggan → Tambah* → jadualkan follow-up.
3. **Pelanggan minta harga**: *Kira loan* dari profil pelanggan → *Simpan senario* → *Sebut harga PDF* atau *WhatsApp*.
4. **Hantar loan**: *Mohon loan* → muat naik dokumen ikut senarai semak → kemas kini status bila bank beri keputusan.
5. **Penyerahan**: tukar status ke *Diserahkan* → komisen direkod automatik.
6. **Setiap minggu**: *Tetapan → Backup* dan simpan fail di Google Drive peribadi.

### Had diketahui
- Carian dibuat dalam memori selepas nyahsulit (sesuai untuk ribuan rekod).
- Tiada penyegerakan antara peranti – satu peranti utama; pindah data melalui backup/restore.
- Tiada notifikasi push untuk follow-up (perlu pelayan). Follow-up dipaparkan bila app dibuka.
- Aktifkan "storan kekal" di Tetapan dan pasang app ke skrin utama untuk mengurangkan risiko browser memadam data.
- Tiada logo/aset rasmi Mitsubishi digunakan.
