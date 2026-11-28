-- Ganti nama layanan menjadi "SAPA Perizinan Belu" pada database yang SUDAH terpasang.
-- Jalankan sekali di SQL Editor Supabase (aman dijalankan ulang).
update public.settings set nama_layanan = 'SAPA Perizinan Belu' where nama_layanan in ('Hotline Informasi Perizinan', 'Hotline Perizinan');

update public.settings set
  pesan_sambutan = replace(replace(pesan_sambutan,
    'Hotline Informasi Perizinan DPMPTSP Kabupaten Belu', 'SAPA Perizinan Belu, layanan informasi perizinan DPMPTSP Kabupaten Belu'),
    'Hotline Perizinan', 'SAPA Perizinan Belu'),
  pesan_tutup = replace(replace(pesan_tutup,
    'Hotline Perizinan DPMPTSP Kabupaten Belu', 'SAPA Perizinan Belu'),
    'Hotline Perizinan', 'SAPA Perizinan Belu'),
  pesan_handoff = replace(pesan_handoff, 'Hotline Perizinan', 'SAPA Perizinan Belu'),
  pesan_luar_jam = replace(pesan_luar_jam, 'Hotline Perizinan', 'SAPA Perizinan Belu'),
  updated_at = now()
where id = 1;

update public.templates set isi = replace(replace(isi,
  'Hotline Perizinan DPMPTSP Kabupaten Belu', 'SAPA Perizinan Belu'),
  'Hotline Perizinan', 'SAPA Perizinan Belu')
where isi like '%Hotline Perizinan%';

update public.channel_config set config = jsonb_set(config, '{nama_pengirim}', '"SAPA Perizinan Belu"')
where channel = 'email' and config->>'nama_pengirim' ilike '%hotline%';
