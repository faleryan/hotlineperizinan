import type { Channel, ConvStatus } from "./supabase";

export const CHANNEL_LABEL: Record<Channel, string> = { whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", email: "Email" };
export const CHANNEL_CLASS: Record<Channel, string> = { whatsapp: "b-wa", instagram: "b-sos", facebook: "b-sos", email: "b-em" };
export const STATUS_LABEL: Record<ConvStatus, string> = { bot: "Dilayani bot", menunggu: "Menunggu petugas", ditangani: "Ditangani", selesai: "Selesai" };
export const STATUS_CLASS: Record<ConvStatus, string> = { bot: "b-info", menunggu: "b-warn", ditangani: "b-ok", selesai: "b-mute" };

const TZ = "Asia/Makassar";

export function jam(iso: string | null | undefined) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
}
export function tanggal(iso: string | null | undefined) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));
}
export function tanggalJam(iso: string | null | undefined) {
  if (!iso) return "";
  return `${tanggal(iso)} ${jam(iso)}`;
}
export function hariIni() {
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date());
}
/** Waktu relatif singkat untuk daftar percakapan. */
export function relatif(iso: string | null | undefined) {
  if (!iso) return "";
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "baru saja";
  if (d < 3600) return `${Math.floor(d / 60)} mnt`;
  if (d < 86400) return jam(iso);
  return tanggal(iso);
}
export function durasi(detik: number | null | undefined) {
  if (!detik) return "–";
  const m = Math.floor(detik / 60), s = Math.round(detik % 60);
  if (m >= 60) return `${Math.floor(m / 60)}j ${m % 60}m`;
  return m ? `${m}m ${s}d` : `${s}d`;
}
export function menitSejak(iso: string | null | undefined) {
  if (!iso) return 0;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
}
export function inisial(nama: string | null | undefined) {
  const p = (nama ?? "?").trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p[1]?.[0] ?? "")).toUpperCase() || "?";
}
export function namaKontak(c?: { nama: string | null; external_id: string; telepon?: string | null } | null) {
  if (!c) return "-";
  return c.nama || c.telepon || c.external_id;
}
/** Samarkan nomor telepon untuk tampilan daftar. */
export function samarkan(no: string | null | undefined) {
  if (!no) return "";
  return no.length > 8 ? `${no.slice(0, 6)}xxxx${no.slice(-4)}` : no;
}
export function downloadCsv(nama: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = "﻿" + rows.map((r) => r.map(esc).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = nama;
  a.click();
  URL.revokeObjectURL(a.href);
}
