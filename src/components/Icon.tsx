const P: Record<string, string> = {
  dasbor: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  inbox: "M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13L22 12v7H2v-7z",
  bot: "M4 8h16v12H4zM12 4v4M9 13v1M15 13v1",
  template: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5",
  buku: "M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z",
  data: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  laporan: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  setel: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1",
  keluar: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11",
  kirim: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  cari: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5",
  tambah: "M12 5v14M5 12h14",
  hapus: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  atas: "M12 19V5M5 12l7-7 7 7",
  bawah: "M12 5v14M19 12l-7 7-7-7",
  cek: "M5 12l5 5L20 7",
  kembali: "M15 18l-6-6 6-6",
  unggah: "M12 16V4M6 10l6-6 6 6M4 20h16",
  unduh: "M12 4v12M6 10l6 6 6-6M4 20h16",
  salin: "M8 8h12v12H8zM4 16V4h12",
  wa: "M4 20l1.3-4A8 8 0 1 1 8 18.7zM9 9c0 3 3 6 6 6l1-1.5-2-1-1 .8a4 4 0 0 1-2.3-2.3l.8-1-1-2z",
  kunci: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
  orang: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
  tutup: "M6 6l12 12M18 6 6 18",
  jam: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  bintang: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  tunggu: "M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9",
  chat: "M4 5h16v11H9l-5 4z",
  menu: "M4 7h16M4 12h16M4 17h16",
};

export function Icon({ name, size = 18 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={P[name] ?? ""} />
    </svg>
  );
}
