import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && key);
export const supabase = createClient(url ?? "https://belum-diatur.supabase.co", key ?? "belum-diatur");
export const SUPABASE_URL = url ?? "";

export type Channel = "whatsapp" | "instagram" | "facebook" | "email";
export type ConvStatus = "bot" | "menunggu" | "ditangani" | "selesai";

export type Profile = { id: string; nama: string; email: string | null; role: "admin" | "petugas"; status: "aktif" | "istirahat" | "offline"; disetujui: boolean };
export type Contact = { id: string; channel: Channel; external_id: string; nama: string | null; telepon: string | null; email: string | null; catatan: string | null; created_at: string };
export type Conversation = {
  id: string; contact_id: string; channel: Channel; status: ConvStatus; assigned_to: string | null; topik: string | null;
  labels: string[]; bot_state: Record<string, unknown>; catatan: string | null; rating: number | null; unread: number;
  last_preview: string | null; last_message_at: string; last_inbound_at: string | null; handoff_at: string | null;
  first_response_at: string | null; closed_at: string | null; created_at: string; contact?: Contact;
};
export type Message = {
  id: string; conversation_id: string; direction: "in" | "out"; sender: "pemohon" | "bot" | "petugas" | "sistem";
  agent_id: string | null; body: string; tipe: string; status: string; error: string | null; created_at: string;
};
export type Settings = {
  id: number; nama_instansi: string; nama_layanan: string; zona_waktu: string; jam_buka: string; jam_tutup: string;
  hari_layanan: number[]; bot_aktif: boolean; auto_assign: boolean; minta_rating: boolean; batas_tunggu_menit: number;
  pesan_sambutan: string; pesan_menu_penutup: string; pesan_handoff: string; pesan_luar_jam: string; pesan_tutup: string; pesan_rating: string;
};
export type ChannelConfig = {
  channel: Channel; aktif: boolean; provider: string | null; config: Record<string, string>;
  status: "belum_terhubung" | "terhubung" | "galat"; pesan_status: string | null; terakhir_dicek: string | null;
};
export type MenuItem = { id: string; parent_id: string | null; urutan: number; judul: string; aksi: "submenu" | "teks" | "info_izin" | "cek_status" | "petugas"; isi: string | null; topik: string | null; aktif: boolean };
export type IzinInfo = { id: string; nama: string; persyaratan: string; waktu_proses: string | null; biaya: string | null; dasar_hukum: string | null; keterangan: string | null; urutan: number; aktif: boolean };
export type Template = { id: string; judul: string; kategori: string | null; isi: string; created_at: string };
export type Permohonan = { id: string; no_registrasi: string; nama_pemohon: string | null; jenis_izin: string | null; tahap: string | null; status: string | null; tanggal_masuk: string | null; tanggal_update: string | null; keterangan: string | null; telepon: string | null };

/** Panggil Edge Function dan kembalikan error dengan pesan yang bisa dibaca. */
export async function callFn<T = any>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as any).context as Response | undefined;
      if (ctx && typeof ctx.json === "function") {
        const j = await ctx.json();
        msg = j?.error ?? msg;
      }
    } catch { /* abaikan */ }
    throw new Error(msg);
  }
  return data as T;
}
