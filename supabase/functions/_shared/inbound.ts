// Pemrosesan pesan masuk + mesin chatbot menu
import { admin, dalamJamLayanan, getSettings, Settings } from "./db.ts";
import { Channel, ChannelInfo, loadChannel, sendText } from "./channels.ts";

type Conv = {
  id: string;
  contact_id: string;
  channel: Channel;
  status: "bot" | "menunggu" | "ditangani" | "selesai";
  assigned_to: string | null;
  topik: string | null;
  bot_state: BotState;
  unread: number;
  closed_at: string | null;
  handoff_at: string | null;
};
type BotState = {
  sudah_sambut?: boolean;
  node?: string | null; // id submenu aktif (null = menu utama)
  menunggu?: "no_registrasi" | "izin" | null;
  menunggu_rating?: boolean;
  subjek?: string;
};
type MenuItem = { id: string; parent_id: string | null; urutan: number; judul: string; aksi: string; isi: string | null; topik: string | null };

export type Inbound = {
  channel: Channel;
  external_id: string; // nomor WA / PSID / email
  nama?: string | null;
  telepon?: string | null;
  email?: string | null;
  text: string;
  tipe?: string;
  external_msg_id?: string | null;
  subjek?: string | null;
};

const FOOTER_KEMBALI = "Ketik 0 untuk menu utama, atau 9 untuk bicara dengan petugas.";

/** Kirim pesan keluar dari bot/sistem dan simpan ke riwayat. */
export async function kirimBot(ch: ChannelInfo, conv: Conv, to: string, text: string, sender: "bot" | "sistem" = "bot") {
  const r = await sendText(ch, to, text, { subject: conv.bot_state?.subjek });
  await admin.from("messages").insert({
    conversation_id: conv.id,
    direction: "out",
    sender,
    body: text,
    external_id: r.external_id ?? null,
    status: r.ok ? "terkirim" : "gagal",
    error: r.ok ? null : r.error,
  });
  await admin.from("conversations").update({ last_message_at: new Date().toISOString(), last_preview: text.slice(0, 140) }).eq("id", conv.id);
  return r;
}

async function catatSistem(convId: string, body: string) {
  await admin.from("messages").insert({ conversation_id: convId, direction: "out", sender: "sistem", body, status: "catatan" });
}

export async function pilihPetugas(): Promise<string | null> {
  const { data: petugas } = await admin.from("profiles").select("id").eq("status", "aktif");
  if (!petugas?.length) return null;
  const { data: beban } = await admin
    .from("conversations")
    .select("assigned_to")
    .in("status", ["menunggu", "ditangani"])
    .not("assigned_to", "is", null);
  const hitung = new Map<string, number>(petugas.map((p) => [p.id, 0]));
  for (const b of beban ?? []) if (hitung.has(b.assigned_to)) hitung.set(b.assigned_to, (hitung.get(b.assigned_to) ?? 0) + 1);
  return [...hitung.entries()].sort((a, b) => a[1] - b[1])[0][0];
}

/** Teruskan percakapan ke antrean petugas. */
export async function handoff(ch: ChannelInfo, conv: Conv, to: string, s: Settings, kirimPesan = true) {
  const assigned = s.auto_assign ? await pilihPetugas() : null;
  await admin
    .from("conversations")
    .update({
      status: "menunggu",
      handoff_at: new Date().toISOString(),
      bot_state: { subjek: conv.bot_state?.subjek },
      assigned_to: assigned,
      topik: conv.topik ?? "Konsultasi petugas",
    })
    .eq("id", conv.id);
  await catatSistem(conv.id, assigned ? "Diteruskan ke antrean petugas (ditugaskan otomatis)." : "Diteruskan ke antrean petugas.");
  if (kirimPesan) await kirimBot(ch, conv, to, dalamJamLayanan(s) ? s.pesan_handoff : s.pesan_luar_jam);
}

async function anakMenu(parent: string | null): Promise<MenuItem[]> {
  let q = admin.from("bot_menu").select("*").eq("aktif", true).order("urutan");
  q = parent ? q.eq("parent_id", parent) : q.is("parent_id", null);
  const { data } = await q;
  return (data ?? []) as MenuItem[];
}

function daftar(items: { judul?: string; nama?: string }[]) {
  return items.map((it, i) => `${i + 1}. ${it.judul ?? it.nama}`).join("\n");
}

async function daftarIzin() {
  const { data } = await admin.from("izin_info").select("*").eq("aktif", true).order("urutan");
  return data ?? [];
}

async function setState(conv: Conv, state: BotState, extra: Record<string, unknown> = {}) {
  conv.bot_state = state;
  await admin.from("conversations").update({ bot_state: state, ...extra }).eq("id", conv.id);
}

async function kirimMenuUtama(ch: ChannelInfo, conv: Conv, to: string, s: Settings, denganSambutan: boolean) {
  const items = await anakMenu(null);
  const teks = [denganSambutan ? s.pesan_sambutan : "Menu utama:", "", daftar(items), "", s.pesan_menu_penutup].join("\n");
  await setState(conv, { ...conv.bot_state, sudah_sambut: true, node: null, menunggu: null });
  await kirimBot(ch, conv, to, teks);
}

/** Mesin chatbot: menjawab berdasarkan pilihan angka. */
async function jalankanBot(ch: ChannelInfo, conv: Conv, to: string, text: string, s: Settings) {
  const t = text.trim();
  const st = conv.bot_state ?? {};

  if (!st.sudah_sambut || t === "0" || /^(menu|mulai|start)$/i.test(t)) {
    return kirimMenuUtama(ch, conv, to, s, !st.sudah_sambut);
  }
  if (t === "9" || /^(petugas|admin|cs|operator)$/i.test(t)) {
    return handoff(ch, conv, to, s);
  }

  // Menunggu nomor registrasi
  if (st.menunggu === "no_registrasi") {
    const { data: p } = await admin.from("permohonan").select("*").ilike("no_registrasi", t.replace(/[%_]/g, "")).maybeSingle();
    if (!p) {
      return kirimBot(ch, conv, to, `Nomor registrasi "${t}" tidak ditemukan. Periksa kembali penulisannya lalu kirim ulang.\n\n${FOOTER_KEMBALI}`);
    }
    const baris = [
      `Status permohonan ${p.no_registrasi}`,
      p.nama_pemohon ? `Pemohon: ${p.nama_pemohon}` : null,
      p.jenis_izin ? `Jenis izin: ${p.jenis_izin}` : null,
      p.tahap ? `Tahap: ${p.tahap}` : null,
      p.status ? `Status: ${p.status}` : null,
      p.tanggal_update ? `Diperbarui: ${p.tanggal_update}` : null,
      p.keterangan ? `Keterangan: ${p.keterangan}` : null,
      "",
      FOOTER_KEMBALI,
    ].filter((x) => x !== null).join("\n");
    conv.topik = "Cek status permohonan";
    await setState(conv, { ...st, menunggu: null }, { topik: conv.topik });
    return kirimBot(ch, conv, to, baris);
  }

  // Memilih jenis izin
  if (st.menunggu === "izin") {
    const izin = await daftarIzin();
    const n = parseInt(t);
    const it = Number.isFinite(n) ? izin[n - 1] : undefined;
    if (!it) return kirimBot(ch, conv, to, `Pilihan tidak dikenali. Balas dengan angka:\n${daftar(izin)}\n\n${FOOTER_KEMBALI}`);
    const rincian = [
      it.waktu_proses ? `Waktu proses: ${it.waktu_proses}` : null,
      it.biaya ? `Biaya: ${it.biaya}` : null,
      it.dasar_hukum ? `Dasar hukum: ${it.dasar_hukum}` : null,
    ].filter(Boolean).join("\n");
    const teks = [
      `*${it.nama}*`,
      `Persyaratan:\n${it.persyaratan}`,
      rincian || null,
      it.keterangan || null,
      `Ketik angka lain untuk melihat izin lainnya.\n${FOOTER_KEMBALI}`,
    ].filter(Boolean).join("\n\n");
    conv.topik = it.nama;
    await admin.from("conversations").update({ topik: it.nama }).eq("id", conv.id);
    return kirimBot(ch, conv, to, teks);
  }

  const items = await anakMenu(st.node ?? null);
  const n = parseInt(t);
  const item = Number.isFinite(n) && String(n) === t ? items[n - 1] : undefined;
  if (!item) {
    return kirimBot(ch, conv, to, `Mohon maaf, pilihan tidak dikenali. Silakan balas dengan angka:\n${daftar(items)}\n\n${FOOTER_KEMBALI}`);
  }
  if (item.topik) {
    conv.topik = item.topik;
    await admin.from("conversations").update({ topik: item.topik }).eq("id", conv.id);
  }

  switch (item.aksi) {
    case "submenu": {
      const anak = await anakMenu(item.id);
      await setState(conv, { ...st, node: item.id, menunggu: null });
      return kirimBot(ch, conv, to, [item.isi || item.judul, "", daftar(anak), "", FOOTER_KEMBALI].join("\n"));
    }
    case "info_izin": {
      const izin = await daftarIzin();
      await setState(conv, { ...st, menunggu: "izin" });
      return kirimBot(ch, conv, to, [item.isi || "Pilih jenis izin:", "", daftar(izin), "", FOOTER_KEMBALI].join("\n"));
    }
    case "cek_status":
      await setState(conv, { ...st, menunggu: "no_registrasi" });
      return kirimBot(ch, conv, to, `${item.isi || "Silakan kirim nomor registrasi permohonan Anda."}\n\n${FOOTER_KEMBALI}`);
    case "petugas":
      return handoff(ch, conv, to, s);
    default:
      return kirimBot(ch, conv, to, `${item.isi ?? ""}\n\n${FOOTER_KEMBALI}`);
  }
}

/** Titik masuk semua pesan dari pemohon. */
export async function prosesMasuk(m: Inbound) {
  // Abaikan duplikat (webhook bisa dikirim ulang)
  if (m.external_msg_id) {
    const { data: dup } = await admin.from("messages").select("id").eq("external_id", m.external_msg_id).maybeSingle();
    if (dup) return;
  }
  const ch = await loadChannel(m.channel);
  if (!ch.aktif) return;
  const s = await getSettings();

  // Kontak
  const { data: contact } = await admin
    .from("contacts")
    .upsert(
      {
        channel: m.channel,
        external_id: m.external_id,
        ...(m.nama ? { nama: m.nama } : {}),
        ...(m.telepon ? { telepon: m.telepon } : {}),
        ...(m.email ? { email: m.email } : {}),
      },
      { onConflict: "channel,external_id" },
    )
    .select()
    .single();
  if (!contact) return;

  // Percakapan terakhir
  const { data: last } = await admin
    .from("conversations")
    .select("*")
    .eq("contact_id", contact.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const now = new Date().toISOString();
  let conv = last as Conv | null;

  // Penilaian kepuasan setelah percakapan ditutup
  if (conv && conv.status === "selesai" && conv.bot_state?.menunggu_rating) {
    const jam = (Date.now() - new Date(conv.closed_at ?? now).getTime()) / 36e5;
    const nilai = parseInt(m.text.trim());
    if (jam < 24 && /^[1-5]$/.test(m.text.trim())) {
      await admin.from("messages").insert({ conversation_id: conv.id, direction: "in", sender: "pemohon", body: m.text, external_id: m.external_msg_id, status: "diterima" });
      await admin.from("conversations").update({ rating: nilai, bot_state: {}, last_inbound_at: now }).eq("id", conv.id);
      conv.bot_state = {};
      await kirimBot(ch, conv, m.external_id, "Terima kasih atas penilaian Anda.");
      return;
    }
    await admin.from("conversations").update({ bot_state: {} }).eq("id", conv.id);
  }

  let baru = false;
  if (!conv || conv.status === "selesai") {
    baru = true;
    const pakaiBot = s.bot_aktif && m.channel !== "email";
    const { data } = await admin
      .from("conversations")
      .insert({
        contact_id: contact.id,
        channel: m.channel,
        status: pakaiBot ? "bot" : "menunggu",
        bot_state: m.subjek ? { subjek: m.subjek } : {},
        topik: m.channel === "email" && m.subjek ? m.subjek.slice(0, 80) : null,
      })
      .select()
      .single();
    conv = data as Conv;
  }

  await admin.from("messages").insert({
    conversation_id: conv.id,
    direction: "in",
    sender: "pemohon",
    body: m.text,
    tipe: m.tipe ?? "text",
    external_id: m.external_msg_id ?? null,
    status: "diterima",
  });
  await admin
    .from("conversations")
    .update({ last_message_at: now, last_inbound_at: now, last_preview: m.text.slice(0, 140), unread: (baru ? 0 : conv.unread ?? 0) + 1 })
    .eq("id", conv.id);

  if (conv.status === "bot") {
    if (!s.bot_aktif) return handoff(ch, conv, m.external_id, s);
    if (m.tipe && m.tipe !== "text") {
      return kirimBot(ch, conv, m.external_id, `Mohon maaf, chatbot hanya dapat membaca pesan teks.\n\n${FOOTER_KEMBALI}`);
    }
    return jalankanBot(ch, conv, m.external_id, m.text, s);
  }
  if (baru) {
    // Bot nonaktif atau email: langsung masuk antrean petugas
    await handoff(ch, conv, m.external_id, s, m.channel !== "email");
  }
}

/** Pesan yang dikirim petugas langsung dari aplikasi WhatsApp Business di HP (mode Coexistence). */
export async function catatEchoDariHP(external_id: string, text: string, external_msg_id?: string) {
  if (external_msg_id) {
    const { data: dup } = await admin.from("messages").select("id").eq("external_id", external_msg_id).maybeSingle();
    if (dup) return;
  }
  const { data: contact } = await admin.from("contacts").select("id").eq("channel", "whatsapp").eq("external_id", external_id).maybeSingle();
  if (!contact) return;
  const { data: conv } = await admin
    .from("conversations")
    .select("*")
    .eq("contact_id", contact.id)
    .neq("status", "selesai")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!conv) return;
  const now = new Date().toISOString();
  await admin.from("messages").insert({
    conversation_id: conv.id, direction: "out", sender: "petugas", body: text, external_id: external_msg_id ?? null, status: "terkirim", error: null,
  });
  await admin
    .from("conversations")
    .update({
      status: "ditangani",
      handoff_at: conv.handoff_at ?? now,
      first_response_at: conv.first_response_at ?? now,
      last_message_at: now,
      last_preview: `[HP] ${text}`.slice(0, 140),
    })
    .eq("id", conv.id);
}
