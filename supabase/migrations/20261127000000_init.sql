-- =====================================================================
-- Hotline Informasi Perizinan — DPMPTSP Kabupaten Belu
-- Skema database Supabase (jalankan sekali di SQL Editor atau `supabase db push`)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. PROFIL PENGGUNA (petugas & admin)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nama text not null default '',
  email text,
  role text not null default 'petugas' check (role in ('admin','petugas')),
  status text not null default 'aktif' check (status in ('aktif','istirahat','offline')),
  disetujui boolean not null default false, -- akun baru harus disetujui admin (kecuali admin pertama)
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists disetujui boolean not null default false;

-- Pengguna pertama otomatis menjadi admin.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare jumlah int;
begin
  select count(*) into jumlah from public.profiles;
  -- Peran & persetujuan TIDAK diambil dari metadata (bisa dipalsukan saat daftar).
  -- Akun yang dibuat admin lewat menu Pengguna disetujui oleh Edge Function `admin`.
  insert into public.profiles (id, nama, email, role, disetujui)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nama', split_part(new.email, '@', 1)),
    new.email,
    case when jumlah = 0 then 'admin' else 'petugas' end,
    jumlah = 0
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and disetujui);
$$;

-- Petugas yang sudah disetujui
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and disetujui);
$$;

-- ---------------------------------------------------------------------
-- 2. PENGATURAN UMUM (satu baris, id = 1)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  nama_instansi text not null default 'DPMPTSP Kabupaten Belu',
  nama_layanan text not null default 'Hotline Informasi Perizinan',
  zona_waktu text not null default 'Asia/Makassar',
  jam_buka time not null default '08:00',
  jam_tutup time not null default '16:00',
  hari_layanan int[] not null default '{1,2,3,4,5}', -- 1=Senin ... 7=Minggu
  bot_aktif boolean not null default true,
  auto_assign boolean not null default true,
  minta_rating boolean not null default true,
  batas_tunggu_menit int not null default 15,
  pesan_sambutan text not null default 'Selamat datang di Hotline Informasi Perizinan DPMPTSP Kabupaten Belu.',
  pesan_menu_penutup text not null default 'Balas dengan angka pilihan Anda. Ketik 0 kapan saja untuk kembali ke menu utama.',
  pesan_handoff text not null default 'Terima kasih. Pertanyaan Anda kami teruskan ke petugas. Mohon tunggu sebentar.',
  pesan_luar_jam text not null default 'Saat ini di luar jam layanan petugas (Senin–Jumat, 08.00–16.00 WITA). Pesan Anda sudah kami terima dan akan dibalas pada jam layanan berikutnya.',
  pesan_tutup text not null default 'Percakapan ini kami tutup. Terima kasih telah menghubungi Hotline Perizinan DPMPTSP Kabupaten Belu.',
  pesan_rating text not null default 'Mohon beri penilaian layanan kami dengan membalas angka 1 sampai 5 (5 = sangat puas).',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ---------------------------------------------------------------------
-- 3. SALURAN (WhatsApp, Instagram, Facebook, Email)
--    channel_config  : data publik (boleh dibaca petugas)
--    channel_secrets : token/kunci rahasia — TIDAK bisa dibaca dari browser
-- ---------------------------------------------------------------------
create table if not exists public.channel_config (
  channel text primary key check (channel in ('whatsapp','instagram','facebook','email')),
  aktif boolean not null default false,
  provider text,                         -- whatsapp: 'meta' | '360dialog' ; email: 'resend'
  config jsonb not null default '{}',    -- phone_number_id, waba_id, nomor_tampil, page_id, ig_id, email_pengirim, ...
  status text not null default 'belum_terhubung' check (status in ('belum_terhubung','terhubung','galat')),
  pesan_status text,
  terakhir_dicek timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.channel_config (channel) values ('whatsapp'),('instagram'),('facebook'),('email')
on conflict do nothing;

create table if not exists public.channel_secrets (
  channel text primary key references public.channel_config(channel) on delete cascade,
  access_token text,     -- Meta: permanent/system-user token ; IG/FB: page access token
  api_key text,          -- 360dialog D360-API-KEY ; Resend API key
  app_secret text,       -- Meta App Secret (verifikasi tanda tangan webhook)
  verify_token text,     -- token verifikasi webhook Meta
  inbound_key text,      -- kunci rahasia untuk webhook email masuk
  updated_at timestamptz not null default now()
);
insert into public.channel_secrets (channel, verify_token, inbound_key)
select c, encode(gen_random_bytes(16), 'hex'), encode(gen_random_bytes(16), 'hex')
from unnest(array['whatsapp','instagram','facebook','email']) as c
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 4. KONTAK, PERCAKAPAN, PESAN
-- ---------------------------------------------------------------------
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  external_id text not null,          -- nomor WA (628xxx), IGSID/PSID, atau alamat email
  nama text,
  telepon text,
  email text,
  catatan text,
  created_at timestamptz not null default now(),
  unique (channel, external_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  channel text not null,
  status text not null default 'bot' check (status in ('bot','menunggu','ditangani','selesai')),
  assigned_to uuid references public.profiles(id) on delete set null,
  topik text,
  labels text[] not null default '{}',
  bot_state jsonb not null default '{}',
  catatan text,
  rating int check (rating between 1 and 5),
  unread int not null default 0,
  last_preview text,
  last_message_at timestamptz not null default now(),
  last_inbound_at timestamptz,
  handoff_at timestamptz,
  first_response_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists conversations_status_idx on public.conversations (status, last_message_at desc);
create index if not exists conversations_contact_idx on public.conversations (contact_id, created_at desc);
create index if not exists conversations_created_idx on public.conversations (created_at);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction text not null check (direction in ('in','out')),
  sender text not null check (sender in ('pemohon','bot','petugas','sistem')),
  agent_id uuid references public.profiles(id) on delete set null,
  body text not null default '',
  tipe text not null default 'text',
  external_id text,
  status text not null default 'terkirim' check (status in ('diterima','terkirim','sampai','dibaca','gagal','catatan')),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at);
create index if not exists messages_ext_idx on public.messages (external_id);

-- ---------------------------------------------------------------------
-- 5. KONTEN: TEMPLATE, INFO IZIN, MENU BOT, DATA PERMOHONAN
-- ---------------------------------------------------------------------
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  kategori text,
  isi text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.izin_info (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  persyaratan text not null default '',
  waktu_proses text,
  biaya text,
  dasar_hukum text,
  keterangan text,
  urutan int not null default 0,
  aktif boolean not null default true,
  updated_at timestamptz not null default now()
);

-- aksi: submenu (tampilkan anak), teks (kirim isi), info_izin (daftar dari izin_info),
--       cek_status (minta no. registrasi), petugas (teruskan ke petugas)
create table if not exists public.bot_menu (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.bot_menu(id) on delete cascade,
  urutan int not null default 0,
  judul text not null,
  aksi text not null default 'teks' check (aksi in ('submenu','teks','info_izin','cek_status','petugas')),
  isi text,
  topik text,
  aktif boolean not null default true
);

create table if not exists public.permohonan (
  id uuid primary key default gen_random_uuid(),
  no_registrasi text not null unique,
  nama_pemohon text,
  jenis_izin text,
  tahap text,
  status text,
  tanggal_masuk date,
  tanggal_update date,
  keterangan text,
  telepon text,
  imported_at timestamptz not null default now()
);
create index if not exists permohonan_no_idx on public.permohonan (lower(no_registrasi));

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.channel_config enable row level security;
alter table public.channel_secrets enable row level security; -- tanpa policy = hanya service role
alter table public.contacts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.templates enable row level security;
alter table public.izin_info enable row level security;
alter table public.bot_menu enable row level security;
alter table public.permohonan enable row level security;

-- profiles
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (public.is_admin() or (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and disetujui = (select p.disetujui from public.profiles p where p.id = auth.uid())
  ));

-- settings & channel_config: baca semua petugas, ubah admin (channel_config diubah lewat Edge Function)
drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings for select to authenticated using (public.is_staff());
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists channel_read on public.channel_config;
create policy channel_read on public.channel_config for select to authenticated using (public.is_staff());

-- data layanan: semua petugas yang login
drop policy if exists contacts_all on public.contacts;
create policy contacts_all on public.contacts for all to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists conv_read on public.conversations;
create policy conv_read on public.conversations for select to authenticated using (public.is_staff());
drop policy if exists conv_update on public.conversations;
create policy conv_update on public.conversations for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists msg_read on public.messages;
create policy msg_read on public.messages for select to authenticated using (public.is_staff());
-- petugas hanya boleh menambah catatan internal langsung; pesan keluar lewat Edge Function
drop policy if exists msg_note on public.messages;
create policy msg_note on public.messages for insert to authenticated
  with check (public.is_staff() and status = 'catatan' and sender = 'sistem' and direction = 'out');

drop policy if exists templates_all on public.templates;
create policy templates_all on public.templates for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- konten bot & data permohonan: baca semua, ubah admin
drop policy if exists izin_read on public.izin_info;
create policy izin_read on public.izin_info for select to authenticated using (public.is_staff());
drop policy if exists izin_admin on public.izin_info;
create policy izin_admin on public.izin_info for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists menu_read on public.bot_menu;
create policy menu_read on public.bot_menu for select to authenticated using (public.is_staff());
drop policy if exists menu_admin on public.bot_menu;
create policy menu_admin on public.bot_menu for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists permohonan_read on public.permohonan;
create policy permohonan_read on public.permohonan for select to authenticated using (public.is_staff());
drop policy if exists permohonan_admin on public.permohonan;
create policy permohonan_admin on public.permohonan for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 7. REALTIME
-- ---------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.messages; exception when others then null; end;
  begin alter publication supabase_realtime add table public.conversations; exception when others then null; end;
end $$;

-- ---------------------------------------------------------------------
-- 8. STATISTIK DASBOR & LAPORAN
-- ---------------------------------------------------------------------
create or replace function public.dashboard_stats(p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security invoker set search_path = public as $$
  with c as (
    select * from conversations where created_at >= p_from and created_at < p_to
  ),
  prev as (
    select count(*) n from conversations
    where created_at >= p_from - (p_to - p_from) and created_at < p_from
  ),
  s as (select batas_tunggu_menit, zona_waktu from settings where id = 1)
  select jsonb_build_object(
    'total', (select count(*) from c),
    'total_sebelumnya', (select n from prev),
    'menunggu', (select count(*) from conversations where status = 'menunggu'),
    'menunggu_lama', (select count(*) from conversations, s
                      where status = 'menunggu' and handoff_at < now() - make_interval(mins => s.batas_tunggu_menit)),
    'ditangani', (select count(*) from conversations where status = 'ditangani'),
    'respons_rata_detik', (select coalesce(round(avg(extract(epoch from first_response_at - handoff_at))), 0)
                           from c where first_response_at is not null and handoff_at is not null),
    'selesai_oleh_bot', (select count(*) from c where handoff_at is null and status in ('selesai','bot')),
    'rating_rata', (select round(avg(rating)::numeric, 1) from c where rating is not null),
    'rating_jumlah', (select count(*) from c where rating is not null),
    'per_hari', (
      select coalesce(jsonb_agg(row_to_json(x) order by x.tanggal), '[]'::jsonb) from (
        select d::date as tanggal,
          count(cv.id) filter (where cv.channel = 'whatsapp') as whatsapp,
          count(cv.id) filter (where cv.channel in ('instagram','facebook')) as sosmed,
          count(cv.id) filter (where cv.channel = 'email') as email
        from generate_series(
               (now() at time zone (select zona_waktu from settings where id = 1))::date - 6,
               (now() at time zone (select zona_waktu from settings where id = 1))::date,
               interval '1 day') d
        left join conversations cv
          on (cv.created_at at time zone (select zona_waktu from settings where id = 1))::date = d::date
        group by d
      ) x
    ),
    'topik', (
      select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) from (
        select topik, count(*) as jumlah from c where topik is not null and topik <> ''
        group by topik order by count(*) desc limit 6
      ) t
    ),
    'petugas', (
      select coalesce(jsonb_agg(row_to_json(a)), '[]'::jsonb) from (
        select p.id, p.nama, p.status,
          count(c.id) as ditangani,
          coalesce(round(avg(extract(epoch from c.first_response_at - c.handoff_at))), 0) as respons_detik
        from profiles p left join c on c.assigned_to = p.id
        group by p.id, p.nama, p.status order by count(c.id) desc
      ) a
    )
  );
$$;

-- ---------------------------------------------------------------------
-- 9. DATA AWAL MENU BOT, INFO IZIN, TEMPLATE
--    (contoh — silakan sesuaikan di menu Alur Chatbot & Info Izin)
-- ---------------------------------------------------------------------
do $$
declare root_count int;
begin
  select count(*) into root_count from public.bot_menu;
  if root_count = 0 then
    insert into public.bot_menu (urutan, judul, aksi, isi, topik) values
      (1, 'Info persyaratan izin', 'info_izin', 'Pilih jenis izin yang ingin Anda ketahui persyaratannya:', 'Persyaratan izin'),
      (2, 'Cek status permohonan', 'cek_status', 'Silakan kirim nomor registrasi permohonan Anda.', 'Cek status permohonan'),
      (3, 'Jadwal & lokasi layanan', 'teks', 'Mal Pelayanan Publik / Kantor DPMPTSP Kabupaten Belu' || chr(10) || 'Alamat: [ISI ALAMAT KANTOR]' || chr(10) || 'Jam layanan: Senin–Jumat, 08.00–16.00 WITA', 'Jadwal & lokasi'),
      (4, 'Bicara dengan petugas', 'petugas', null, 'Konsultasi petugas');
  end if;
end $$;

insert into public.izin_info (nama, persyaratan, waktu_proses, biaya, urutan)
select * from (values
  ('NIB & Perizinan Berusaha (OSS RBA)', '[ISI PERSYARATAN]', '[ISI WAKTU PROSES]', '[ISI BIAYA]', 1),
  ('PBG (Persetujuan Bangunan Gedung)', '[ISI PERSYARATAN]', '[ISI WAKTU PROSES]', '[ISI BIAYA]', 2),
  ('Izin Praktik Tenaga Kesehatan', '[ISI PERSYARATAN]', '[ISI WAKTU PROSES]', '[ISI BIAYA]', 3),
  ('Izin Reklame', '[ISI PERSYARATAN]', '[ISI WAKTU PROSES]', '[ISI BIAYA]', 4)
) v(nama, persyaratan, waktu_proses, biaya, urutan)
where not exists (select 1 from public.izin_info);

insert into public.templates (judul, kategori, isi)
select * from (values
  ('Salam pembuka', 'Umum', 'Selamat pagi Bapak/Ibu, terima kasih telah menghubungi Hotline Perizinan DPMPTSP Kabupaten Belu. Ada yang bisa kami bantu?'),
  ('Jam layanan', 'Umum', 'Jam layanan kantor kami Senin–Jumat pukul 08.00–16.00 WITA.'),
  ('Minta nomor registrasi', 'Status', 'Mohon kirimkan nomor registrasi permohonan Bapak/Ibu agar kami dapat mengecek statusnya.'),
  ('Sedang diproses', 'Status', 'Permohonan Bapak/Ibu sedang dalam proses. Kami akan menginformasikan kembali bila ada perkembangan.')
) v(judul, kategori, isi)
where not exists (select 1 from public.templates);
