// Klien Supabase dengan service role (hanya dipakai di Edge Function, tidak pernah di browser)
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
export const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
export const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
export const GRAPH_VERSION = Deno.env.get("GRAPH_VERSION") ?? "v25.0";

export const admin: SupabaseClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Ambil pengguna yang memanggil fungsi dari header Authorization. */
export async function getCaller(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: profile } = await admin.from("profiles").select("*").eq("id", data.user.id).single();
  return profile ? { user: data.user, profile } : null;
}

export type Settings = {
  nama_instansi: string;
  nama_layanan: string;
  zona_waktu: string;
  jam_buka: string;
  jam_tutup: string;
  hari_layanan: number[];
  bot_aktif: boolean;
  auto_assign: boolean;
  minta_rating: boolean;
  pesan_sambutan: string;
  pesan_menu_penutup: string;
  pesan_handoff: string;
  pesan_luar_jam: string;
  pesan_tutup: string;
  pesan_rating: string;
};

export async function getSettings(): Promise<Settings> {
  const { data } = await admin.from("settings").select("*").eq("id", 1).single();
  return data as Settings;
}

/** Apakah sekarang masih dalam jam layanan petugas (menurut zona waktu instansi)? */
export function dalamJamLayanan(s: Settings, now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: s.zona_waktu || "Asia/Makassar",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hariMap: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  const hari = hariMap[get("weekday")];
  const menit = parseInt(get("hour")) * 60 + parseInt(get("minute"));
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m || 0);
  };
  return (s.hari_layanan ?? []).includes(hari) && menit >= toMin(s.jam_buka) && menit < toMin(s.jam_tutup);
}
