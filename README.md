# SAPA Perizinan Belu — DPMPTSP Kabupaten Belu

**SAPA Perizinan Belu** adalah web app untuk melayani pertanyaan perizinan lewat **WhatsApp** (plus Instagram, Facebook Messenger, dan email) dengan **chatbot menu otomatis** dan **dashboard petugas**.

- **Frontend:** React + TypeScript + Vite → di-deploy ke **Vercel**
- **Backend:** **Supabase** (database Postgres, login, realtime, Edge Functions untuk webhook & chatbot)

## Fitur

| Halaman | Isi |
|---|---|
| **Dasbor** | Percakapan masuk, antrean menunggu, rata-rata respons pertama, % dijawab bot, kepuasan, grafik 7 hari per saluran, topik terbanyak, kinerja petugas |
| **Kotak Masuk** | Semua chat dalam satu tempat (realtime), ambil alih dari bot, tugaskan ke petugas, template balasan, catatan internal, cek data permohonan, tutup + minta penilaian 1–5 |
| **Alur Chatbot** | Atur pesan sambutan & menu bertingkat (teks jawaban, sub-menu, daftar info izin, cek status permohonan, teruskan ke petugas) + **simulasi chat** di browser |
| **Template Balasan** | Jawaban siap pakai, `{nama}` diganti otomatis |
| **Info Izin** | Persyaratan, waktu proses, biaya — dikirim chatbot |
| **Data Permohonan** | Impor CSV hasil ekspor SiCantik/OSS → chatbot bisa menjawab “cek status permohonan” |
| **Laporan** | Filter tanggal/saluran/status, ringkasan, unduh CSV |
| **Pengaturan** | Jam layanan, pembagian otomatis, **koneksi WhatsApp**, Instagram/Facebook, email, akun petugas |

---

## Langkah 1 — Siapkan Supabase

1. Buat project baru di [supabase.com](https://supabase.com) (region **Singapore** paling dekat).
2. Buka **SQL Editor › New query**, tempel seluruh isi `supabase/migrations/20261127000000_init.sql`, klik **Run**.
   File ini aman dijalankan ulang.
3. Catat dari **Project Settings › API**:
   - `Project URL`
   - `anon public key`
   - `Project ref` (bagian `xxxx` dari `https://xxxx.supabase.co`)

### Sudah memasang versi sebelumnya (nama "Hotline Perizinan")?

Jalankan juga `supabase/migrations/20261128000000_rebrand_sapa.sql` di SQL Editor. File ini mengganti nama layanan dan teks pesan bot menjadi **SAPA Perizinan Belu** tanpa menyentuh data lain. Setelah itu deploy ulang fungsi `webhook` dan `send-message` (Langkah 2), lalu deploy ulang frontend di Vercel.

## Langkah 2 — Deploy Edge Functions (webhook & chatbot)

Butuh Node.js terpasang. Jalankan dari folder proyek ini:

```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF>

npx supabase functions deploy webhook --no-verify-jwt
npx supabase functions deploy email-inbound --no-verify-jwt
npx supabase functions deploy send-message
npx supabase functions deploy admin
```

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan `SUPABASE_ANON_KEY` sudah otomatis tersedia untuk fungsi; tidak perlu diisi manual.
Token WhatsApp/Meta **tidak** disimpan di file atau Vercel — diisi lewat halaman **Pengaturan** dan disimpan di tabel rahasia yang tidak bisa dibaca dari browser.

## Langkah 3 — Coba di komputer (opsional)

```bash
npm install
cp .env.example .env     # isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev              # buka http://localhost:5173
```

## Langkah 4 — Deploy ke Vercel

1. Unggah folder ini ke repository GitHub (tanpa `node_modules` dan `.env`).
2. Di [vercel.com](https://vercel.com) › **Add New › Project** › pilih repository. Framework otomatis terdeteksi **Vite**.
3. Isi **Environment Variables**:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public key
4. Klik **Deploy**. `vercel.json` sudah mengatur agar semua halaman (mis. `/inbox`) tidak 404.
5. Di Supabase › **Authentication › URL Configuration**, isi **Site URL** dengan alamat Vercel Anda.

## Langkah 5 — Akun pertama

1. Buka aplikasi › **Belum punya akun? Daftar**. **Akun pertama otomatis menjadi admin.**
   Jika Supabase meminta konfirmasi email, klik tautan di email lalu masuk.
2. Tambah petugas lewat **Pengaturan › Pengguna › Tambah petugas** (langsung aktif).
   Orang yang mendaftar sendiri akan berstatus *Belum disetujui* dan tidak bisa melihat data apa pun sampai admin menekan **Setujui**.
   Untuk menutup pendaftaran sama sekali: Supabase › Authentication › Sign In / Providers › matikan *Allow new users to sign up*.

## Langkah 6 — Hubungkan nomor WhatsApp

Buka **Pengaturan › WhatsApp**. Ada dua cara:

### A. Nomor yang sudah ada, tetap bisa dipakai di HP (disarankan) — 360dialog Coexistence

1. Pastikan nomor dinas memakai aplikasi **WhatsApp Business** versi terbaru (minimal 2.24.17) dan sudah aktif beberapa hari.
2. Daftar di **hub.360dialog.com** dengan akun Facebook/Meta Business instansi.
3. Pilih **Connect your existing WhatsApp Business app**, masukkan nomor, pindai kode QR dari aplikasi di HP, setujui sinkronisasi riwayat chat (hanya bisa sekali saat onboarding).
4. Buat **API key** untuk nomor tersebut di Client Hub.
5. Di aplikasi: pilih cara **360dialog**, tempel API key, centang **Aktifkan saluran WhatsApp**, klik **Simpan & uji koneksi**.
   URL webhook didaftarkan otomatis ke 360dialog.
6. Kirim “halo” dari HP lain ke nomor dinas — chatbot akan membalas dan percakapan muncul di Kotak Masuk.

Setelah terhubung, perangkat tertaut (WhatsApp Web) akan terputus dan perlu ditautkan ulang. Petugas masih bisa membalas dari HP; balasan itu tercatat di dashboard bila mitra meneruskan *message echoes*.

### B. Meta WhatsApp Cloud API langsung

Untuk nomor baru, atau nomor yang akunnya sudah dihapus dari aplikasi WhatsApp (riwayat chat hilang, nomor tidak bisa dipakai di HP lagi).

1. [developers.facebook.com](https://developers.facebook.com) › buat aplikasi tipe **Business** › tambah produk **WhatsApp**.
2. Tambahkan dan verifikasi nomor di **API Setup**; catat **Phone Number ID** dan **WhatsApp Business Account ID**.
3. Buat token permanen: Business Settings › **System Users** › Generate token (izin `whatsapp_business_messaging`, `whatsapp_business_management`).
4. Di aplikasi: pilih **Meta Cloud API**, isi Phone Number ID, WABA ID, token, dan **App Secret** (App Settings › Basic).
5. Di Meta › WhatsApp › **Configuration › Webhook**: tempel **Callback URL** dan **Verify token** dari halaman Pengaturan, lalu subscribe field `messages`.
6. Klik **Simpan & uji koneksi**.

> **Aturan Meta yang perlu diketahui petugas:** balasan bebas hanya bisa dikirim dalam **24 jam** sejak pesan terakhir pemohon. Di luar itu, aplikasi menolak pengiriman dan menampilkan peringatan. Biaya percakapan Meta/mitra dapat berlaku — cek tarif terbaru penyedia Anda.

### Mitra lain (Qiscus, SleekFlow, Wati, dll.)

API mereka berbeda dari format Meta Cloud API. Integrasinya bisa ditambahkan di `supabase/functions/_shared/channels.ts` (fungsi `sendText`) dan `webhook/index.ts`.

## Langkah 7 — Instagram, Facebook, Email (opsional)

- **Instagram/Facebook:** Pengaturan › Instagram & Facebook. Pakai aplikasi Meta yang sama, tambah produk Messenger/Instagram, set webhook (Callback URL + Verify token), tempel **Page Access Token**.
- **Email:** Pengaturan › Email. Balasan dikirim via [Resend](https://resend.com) (domain harus diverifikasi). Email masuk diteruskan ke URL webhook email memakai Mailgun Routes, Cloudflare Email Workers, atau Make/Zapier (format JSON `{from, subject, text}` atau form-data gaya Mailgun).

## Langkah 8 — Isi konten sebelum dibuka untuk publik

1. **Info Izin** — ganti semua `[ISI …]` dengan persyaratan resmi.
2. **Alur Chatbot** — sesuaikan sambutan, menu, dan alamat kantor (menu “Jadwal & lokasi layanan”). Uji di panel simulasi.
3. **Data Permohonan** — impor CSV ekspor SiCantik/OSS (Excel › Simpan Sebagai › CSV). Kolom terdeteksi otomatis dan bisa dicocokkan manual. Ulangi impor berkala; data bernomor sama akan diperbarui.
4. **Template Balasan** dan **Pengaturan › Umum** (jam layanan, hari layanan, penilaian).

## Cara kerja chatbot

```
Pemohon kirim pesan ─► webhook (Edge Function) ─► simpan pesan
   │
   ├─ status "bot" ─► baca angka pilihan ─► balas otomatis (teks / sub-menu / info izin / cek status)
   │                   └─ pilih "petugas" atau ketik 9 ─► masuk antrean (dibagi otomatis ke petugas Aktif)
   │
   └─ status "menunggu"/"ditangani" ─► tampil di Kotak Masuk, petugas membalas ─► send-message ─► WhatsApp
```

- Ketik **0** = kembali ke menu utama, **9** = petugas (selalu tersedia).
- Di luar jam layanan, pemohon tetap masuk antrean dan menerima pesan “di luar jam layanan”.
- Saat petugas menekan **Selesai**, pemohon menerima pesan penutup dan diminta menilai 1–5.

## Struktur folder

```
src/                     Frontend React
  pages/                 Dasbor, Inbox, Chatbot, Templates, IzinInfo, Permohonan, Laporan, Pengaturan, Login
  components/            Layout (sidebar), ikon, komponen UI
  lib/                   Klien Supabase, auth, format tanggal
supabase/
  migrations/            Skema database + RLS + data awal
  functions/
    webhook/             Terima pesan WhatsApp/IG/FB + verifikasi Meta
    email-inbound/       Terima email masuk
    send-message/        Kirim balasan petugas & tutup percakapan
    admin/               Simpan token saluran, uji koneksi, kelola akun
    _shared/             Mesin chatbot, pengiriman per saluran
```

## Keamanan

- Semua tabel memakai Row Level Security: hanya petugas yang sudah disetujui yang bisa membaca data.
- Token WhatsApp/Meta/Resend disimpan di `channel_secrets` tanpa policy, jadi hanya Edge Function (service role) yang bisa membacanya.
- Webhook Meta diverifikasi dengan tanda tangan `X-Hub-Signature-256` bila App Secret diisi. Webhook 360dialog dan email memakai kunci rahasia `?key=`, yang bisa dibuat ulang di Pengaturan.

## Pemecahan masalah

| Gejala | Periksa |
|---|---|
| Pesan WA tidak muncul | Pengaturan › WhatsApp status “Terhubung”? Saluran dicentang aktif? Lihat **Supabase › Edge Functions › webhook › Logs** |
| Verifikasi webhook Meta gagal | Verify token harus sama persis; fungsi `webhook` harus di-deploy dengan `--no-verify-jwt` |
| Balasan petugas “gagal” | Alasannya tampil di bawah gelembung pesan bertanda merah (token kedaluwarsa, lewat 24 jam, saldo mitra habis) |
| Halaman `/inbox` 404 di Vercel | Pastikan `vercel.json` ikut ter-upload |
| “Konfigurasi belum lengkap” | Environment variables Vercel belum diisi, lalu **Redeploy** |
