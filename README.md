# MitsuSA – Personal Mitsubishi Sales Assistant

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
| 5 | Analitik, backup/restore, ujian offline penuh, stabilisasi | ⏳ |

## Arahan

```bash
npm install
npm run dev        # pembangunan
npm test           # unit + integrasi (Vitest)
npm run e2e        # end-to-end (Playwright, build + preview)
npm run build      # build produksi (dist/)
npm run icons      # jana semula ikon PWA daripada public/icons/icon.svg
```

## Seni bina

```
src/
  app/              AppShell, routes (HashRouter – sesuai mana-mana static host), UpdatePrompt
  components/ui/    Button, Card, Field, MoneyField, Dialog, ConfirmProvider, Toast, States…
  core/
    crypto/         Web Crypto: AES-GCM 256, PBKDF2-SHA256 (600k)
    security/       vault.ts – PIN, kod pemulihan, lockout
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
- Butiran pegawai bank & catatan dienkrip.
- **Dokumen**: gambar/PDF (maks 10 MB) – kandungan fail DAN nama fail dienkrip (AES-GCM). Gambar besar dimampatkan (maks 2000px). Pratonton, muat turun dan kongsi (Web Share) hanya selepas dinyahsulit dalam memori.
- Senarai semak dokumen & jenis dokumen boleh diubah di Tetapan.
- ⚠️ Jangan guna Dexie `modify()`/`update()` pada jadual `documents` – ia merosakkan `ArrayBuffer` (ada ujian regresi). Guna `patchDocuments()`.
- ⚠️ Jangan panggil Web Crypto di dalam transaksi Dexie – enkrip dahulu, kemudian tulis (jika tidak: `PrematureCommitError`).

### Sebut harga & komisen (Fasa 4B – versi ringkas)
- **Sebut harga PDF** (jsPDF, dimuat hanya bila diperlukan): dari kalkulator atau senario yang disimpan. Nombor berturutan setiap tahun (Q2026-0001). Tempoh sah laku & teks penafian boleh diubah di Tetapan. Setiap PDF direkod dalam timeline pelanggan.
- **Komisen**: satu jumlah lalai per unit (Tetapan). Rekod dicipta automatik bila pelanggan ditanda *Diserahkan* (sekali sahaja), boleh diubah jumlah setiap unit, ditanda *Diterima*. Ringkasan bulanan.
- Ciri lanjutan (bonus sasaran, peratus, ikut model) sengaja belum dibina – tambah bila perlu.

### Keselamatan
- Envelope encryption: Data Encryption Key (DEK) rawak 256-bit mengenkrip medan sensitif pelanggan (nama, telefon, MyKad, e-mel, alamat, pekerjaan, pendapatan, nota) dan ringkasan aktiviti.
- DEK hanya disimpan dalam bentuk *wrapped* – sekali dengan kunci daripada PIN, sekali dengan kunci daripada kod pemulihan. Tukar PIN tidak perlu enkripsi semula data.
- Kunci sesi tidak boleh dieksport, hanya dalam memori; dipadam apabila app dikunci (manual / auto-lock / app tersembunyi).
- Lockout berperingkat selepas 5 cubaan salah (30s → maks 15 minit).
- **Lupa PIN DAN kod pemulihan = data tidak boleh dipulihkan** (reka bentuk enkripsi sebenar).

### Had diketahui
- Carian dibuat dalam memori selepas nyahsulit (sesuai untuk ribuan rekod).
- Backup/restore belum tersedia (Fasa 5). Aktifkan "storan kekal" di Tetapan dan pasang app ke skrin utama untuk mengurangkan risiko browser memadam data.
- Tiada logo/aset rasmi Mitsubishi digunakan.
