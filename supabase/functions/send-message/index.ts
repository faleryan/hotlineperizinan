// Dipanggil dari dashboard: kirim balasan petugas atau tutup percakapan.
// Body: { action: "send", conversation_id, text } | { action: "close", conversation_id }
import { admin, corsHeaders, getCaller, getSettings, json } from "../_shared/db.ts";
import { Channel, loadChannel, sendText } from "../_shared/channels.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await getCaller(req);
  if (!caller) return json({ error: "Tidak terautentikasi" }, 401);

  const { action, conversation_id, text } = await req.json().catch(() => ({}));
  if (!conversation_id) return json({ error: "conversation_id wajib" }, 400);

  const { data: conv } = await admin.from("conversations").select("*, contact:contacts(*)").eq("id", conversation_id).single();
  if (!conv) return json({ error: "Percakapan tidak ditemukan" }, 404);
  const ch = await loadChannel(conv.channel as Channel);
  const now = new Date().toISOString();
  const to = conv.contact.external_id as string;

  if (action === "send") {
    const isi = String(text ?? "").trim();
    if (!isi) return json({ error: "Pesan kosong" }, 400);
    if (conv.channel !== "email") {
      const last = conv.last_inbound_at ? new Date(conv.last_inbound_at).getTime() : 0;
      if (Date.now() - last > 24 * 36e5) {
        return json({ error: "Lebih dari 24 jam sejak pesan terakhir pemohon. Sesuai aturan Meta, pesan bebas tidak bisa dikirim; minta pemohon menghubungi kembali." }, 422);
      }
    }
    const r = await sendText(ch, to, isi, { subject: conv.bot_state?.subjek });
    const { data: msg } = await admin
      .from("messages")
      .insert({
        conversation_id,
        direction: "out",
        sender: "petugas",
        agent_id: caller.profile.id,
        body: isi,
        external_id: r.external_id ?? null,
        status: r.ok ? "terkirim" : "gagal",
        error: r.ok ? null : r.error,
      })
      .select()
      .single();
    if (r.ok) {
      await admin
        .from("conversations")
        .update({
          status: "ditangani",
          assigned_to: conv.assigned_to ?? caller.profile.id,
          handoff_at: conv.handoff_at ?? now,
          first_response_at: conv.first_response_at ?? now,
          last_message_at: now,
          last_preview: isi.slice(0, 140),
          unread: 0,
          bot_state: { subjek: conv.bot_state?.subjek },
        })
        .eq("id", conversation_id);
    }
    return r.ok ? json({ ok: true, message: msg }) : json({ error: `Gagal mengirim: ${r.error}`, message: msg }, 502);
  }

  if (action === "close") {
    const s = await getSettings();
    const mintaRating = s.minta_rating && conv.channel !== "email" && conv.handoff_at;
    await admin
      .from("conversations")
      .update({ status: "selesai", closed_at: now, unread: 0, bot_state: mintaRating ? { menunggu_rating: true } : {} })
      .eq("id", conversation_id);
    await admin.from("messages").insert({
      conversation_id, direction: "out", sender: "sistem", agent_id: caller.profile.id,
      body: `Percakapan ditutup oleh ${caller.profile.nama}.`, status: "catatan",
    });
    const dalam24 = conv.last_inbound_at && Date.now() - new Date(conv.last_inbound_at).getTime() < 24 * 36e5;
    if (conv.channel !== "email" && dalam24 && ch.aktif) {
      const pesan = mintaRating ? `${s.pesan_tutup}\n\n${s.pesan_rating}` : s.pesan_tutup;
      const r = await sendText(ch, to, pesan);
      await admin.from("messages").insert({
        conversation_id, direction: "out", sender: "bot", body: pesan,
        external_id: r.external_id ?? null, status: r.ok ? "terkirim" : "gagal", error: r.ok ? null : r.error,
      });
    }
    return json({ ok: true });
  }

  return json({ error: "Aksi tidak dikenal" }, 400);
});
