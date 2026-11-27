// Webhook publik untuk WhatsApp (Meta Cloud API / 360dialog), Instagram, dan Facebook Messenger.
// URL: https://<project-ref>.supabase.co/functions/v1/webhook
// Untuk 360dialog tambahkan ?key=<kunci webhook> (lihat Pengaturan › WhatsApp).
import { admin } from "../_shared/db.ts";
import { Channel, verifyMetaSignature } from "../_shared/channels.ts";
import { catatEchoDariHP, prosesMasuk } from "../_shared/inbound.ts";

const STATUS_MAP: Record<string, string> = { sent: "terkirim", delivered: "sampai", read: "dibaca", failed: "gagal" };

async function secretsFor(channel: Channel) {
  const [{ data: sec }, { data: cfg }] = await Promise.all([
    admin.from("channel_secrets").select("*").eq("channel", channel).single(),
    admin.from("channel_config").select("*").eq("channel", channel).single(),
  ]);
  return { sec, cfg };
}

function teksDariPesanWA(msg: any): { text: string; tipe: string } {
  switch (msg.type) {
    case "text": return { text: msg.text?.body ?? "", tipe: "text" };
    case "button": return { text: msg.button?.text ?? "", tipe: "text" };
    case "interactive":
      return { text: msg.interactive?.button_reply?.title ?? msg.interactive?.list_reply?.title ?? "", tipe: "text" };
    case "image": return { text: `[Gambar]${msg.image?.caption ? " " + msg.image.caption : ""}`, tipe: "image" };
    case "document": return { text: `[Dokumen] ${msg.document?.filename ?? ""}`.trim(), tipe: "document" };
    case "audio": return { text: "[Pesan suara]", tipe: "audio" };
    case "video": return { text: "[Video]", tipe: "video" };
    case "location": return { text: `[Lokasi] ${msg.location?.latitude},${msg.location?.longitude}`, tipe: "location" };
    case "sticker": return { text: "[Stiker]", tipe: "sticker" };
    default: return { text: `[${msg.type ?? "pesan"}]`, tipe: msg.type ?? "unknown" };
  }
}

async function tanganiWhatsApp(body: any) {
  const { cfg } = await secretsFor("whatsapp");
  const pidTerdaftar = cfg?.config?.phone_number_id;
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      if (pidTerdaftar && v.metadata?.phone_number_id && v.metadata.phone_number_id !== pidTerdaftar) continue;

      // Status pengiriman
      for (const st of v.statuses ?? []) {
        const status = STATUS_MAP[st.status];
        if (!status) continue;
        await admin
          .from("messages")
          .update({ status, error: st.errors?.[0]?.message ?? st.errors?.[0]?.title ?? null })
          .eq("external_id", st.id);
      }

      // Pesan masuk
      const namaMap = new Map<string, string>();
      for (const c of v.contacts ?? []) namaMap.set(c.wa_id, c.profile?.name);
      for (const msg of v.messages ?? []) {
        const { text, tipe } = teksDariPesanWA(msg);
        await prosesMasuk({
          channel: "whatsapp",
          external_id: msg.from,
          nama: namaMap.get(msg.from) ?? null,
          telepon: `+${msg.from}`,
          text,
          tipe,
          external_msg_id: msg.id,
        });
      }

      // Coexistence: balasan petugas dari aplikasi WhatsApp Business di HP
      for (const echo of v.message_echoes ?? []) {
        if (echo.type === "text" && echo.to) await catatEchoDariHP(echo.to, echo.text?.body ?? "", echo.id);
      }
    }
  }
}

async function tanganiMessenger(body: any, channel: "instagram" | "facebook") {
  for (const entry of body.entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      const msg = ev.message;
      if (!msg || msg.is_echo) continue;
      const text = msg.text ?? (msg.attachments?.length ? `[${msg.attachments[0].type ?? "lampiran"}]` : "");
      await prosesMasuk({
        channel,
        external_id: ev.sender?.id,
        text,
        tipe: msg.text ? "text" : "attachment",
        external_msg_id: msg.mid,
      });
    }
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Verifikasi webhook Meta (GET hub.challenge)
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token) {
      const { data } = await admin.from("channel_secrets").select("channel").eq("verify_token", token);
      if (data?.length) return new Response(challenge ?? "", { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const channel: Channel | null =
    body.object === "whatsapp_business_account" ? "whatsapp"
    : body.object === "instagram" ? "instagram"
    : body.object === "page" ? "facebook"
    : null;
  if (!channel) return new Response("ok", { status: 200 });

  // Keamanan: tanda tangan Meta (jika App Secret diisi) atau kunci ?key= (360dialog)
  const { sec, cfg } = await secretsFor(channel);
  if (channel === "whatsapp" && cfg?.provider === "360dialog") {
    if (url.searchParams.get("key") !== sec?.inbound_key) return new Response("Forbidden", { status: 403 });
  } else if (sec?.app_secret) {
    const ok = await verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), sec.app_secret);
    if (!ok) return new Response("Invalid signature", { status: 401 });
  }

  try {
    if (channel === "whatsapp") await tanganiWhatsApp(body);
    else await tanganiMessenger(body, channel);
  } catch (e) {
    console.error("webhook error", e);
  }
  // Selalu balas 200 agar Meta tidak mengirim ulang terus-menerus
  return new Response("ok", { status: 200 });
});
