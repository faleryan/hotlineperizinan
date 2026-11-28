// Pengiriman pesan ke tiap saluran (WhatsApp via Meta Cloud API atau 360dialog, Instagram/Facebook via Graph API, Email via Resend)
import { admin, GRAPH_VERSION } from "./db.ts";

export type Channel = "whatsapp" | "instagram" | "facebook" | "email";

export type ChannelInfo = {
  channel: Channel;
  aktif: boolean;
  provider: string | null;
  config: Record<string, string>;
  secrets: {
    access_token?: string | null;
    api_key?: string | null;
    app_secret?: string | null;
    verify_token?: string | null;
    inbound_key?: string | null;
  };
};

export async function loadChannel(channel: Channel): Promise<ChannelInfo> {
  const [{ data: cfg }, { data: sec }] = await Promise.all([
    admin.from("channel_config").select("*").eq("channel", channel).single(),
    admin.from("channel_secrets").select("*").eq("channel", channel).single(),
  ]);
  return {
    channel,
    aktif: !!cfg?.aktif,
    provider: cfg?.provider ?? null,
    config: (cfg?.config ?? {}) as Record<string, string>,
    secrets: sec ?? {},
  };
}

export type SendResult = { ok: boolean; external_id?: string; error?: string };

async function readError(res: Response) {
  try {
    const j = await res.json();
    return j?.error?.message ?? j?.message ?? j?.meta?.developer_message ?? JSON.stringify(j);
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

export async function sendText(
  ch: ChannelInfo,
  to: string,
  text: string,
  opts: { subject?: string } = {},
): Promise<SendResult> {
  try {
    if (ch.channel === "whatsapp") {
      const body = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { body: text.slice(0, 4096), preview_url: false },
      };
      let res: Response;
      if (ch.provider === "360dialog") {
        if (!ch.secrets.api_key) return { ok: false, error: "API key 360dialog belum diisi" };
        res = await fetch("https://waba-v2.360dialog.io/messages", {
          method: "POST",
          headers: { "D360-API-KEY": ch.secrets.api_key, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } else {
        const pid = ch.config.phone_number_id;
        if (!pid || !ch.secrets.access_token) return { ok: false, error: "Phone Number ID / Access Token belum diisi" };
        res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pid}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${ch.secrets.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      }
      if (!res.ok) return { ok: false, error: await readError(res) };
      const j = await res.json();
      return { ok: true, external_id: j?.messages?.[0]?.id };
    }

    if (ch.channel === "instagram" || ch.channel === "facebook") {
      if (!ch.secrets.access_token) return { ok: false, error: "Page Access Token belum diisi" };
      const res = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/me/messages?access_token=${encodeURIComponent(ch.secrets.access_token)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipient: { id: to }, message: { text: text.slice(0, 1000) }, messaging_type: "RESPONSE" }),
        },
      );
      if (!res.ok) return { ok: false, error: await readError(res) };
      const j = await res.json();
      return { ok: true, external_id: j?.message_id };
    }

    if (ch.channel === "email") {
      if (!ch.secrets.api_key || !ch.config.email_pengirim) return { ok: false, error: "API key Resend / email pengirim belum diisi" };
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${ch.secrets.api_key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: ch.config.nama_pengirim ? `${ch.config.nama_pengirim} <${ch.config.email_pengirim}>` : ch.config.email_pengirim,
          to: [to],
          subject: opts.subject ? (opts.subject.startsWith("Re:") ? opts.subject : `Re: ${opts.subject}`) : "Balasan SAPA Perizinan Belu",
          text,
        }),
      });
      if (!res.ok) return { ok: false, error: await readError(res) };
      const j = await res.json();
      return { ok: true, external_id: j?.id };
    }
    return { ok: false, error: "Saluran tidak dikenal" };
  } catch (e) {
    return { ok: false, error: String((e as Error)?.message ?? e) };
  }
}

/** Uji koneksi saluran; mengembalikan info yang bisa ditampilkan. */
export async function testChannel(ch: ChannelInfo, webhookUrl: string): Promise<{ ok: boolean; pesan: string; info?: Record<string, string> }> {
  try {
    if (ch.channel === "whatsapp" && ch.provider === "360dialog") {
      if (!ch.secrets.api_key) return { ok: false, pesan: "API key 360dialog belum diisi." };
      // Daftarkan URL webhook ke 360dialog sekaligus menguji API key
      const res = await fetch("https://waba-v2.360dialog.io/v1/configs/webhook", {
        method: "POST",
        headers: { "D360-API-KEY": ch.secrets.api_key, "Content-Type": "application/json" },
        body: JSON.stringify({ url: webhookUrl }),
      });
      if (!res.ok) return { ok: false, pesan: `360dialog menolak: ${await readError(res)}` };
      return { ok: true, pesan: "API key valid dan URL webhook sudah didaftarkan ke 360dialog." };
    }
    if (ch.channel === "whatsapp") {
      const pid = ch.config.phone_number_id;
      if (!pid || !ch.secrets.access_token) return { ok: false, pesan: "Phone Number ID dan Access Token wajib diisi." };
      const res = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${pid}?fields=display_phone_number,verified_name,quality_rating`,
        { headers: { Authorization: `Bearer ${ch.secrets.access_token}` } },
      );
      if (!res.ok) return { ok: false, pesan: `Meta menolak: ${await readError(res)}` };
      const j = await res.json();
      let catatan = "";
      if (ch.config.waba_id) {
        const sub = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${ch.config.waba_id}/subscribed_apps`, {
          method: "POST",
          headers: { Authorization: `Bearer ${ch.secrets.access_token}` },
        });
        catatan = sub.ok ? " Aplikasi sudah berlangganan webhook WABA." : ` (Gagal subscribe WABA: ${await readError(sub)})`;
      }
      return {
        ok: true,
        pesan: `Terhubung ke ${j.verified_name ?? "-"} (${j.display_phone_number ?? "-"}).${catatan}`,
        info: { nomor_tampil: j.display_phone_number ?? "", nama_terverifikasi: j.verified_name ?? "", kualitas: j.quality_rating ?? "" },
      };
    }
    if (ch.channel === "instagram" || ch.channel === "facebook") {
      if (!ch.secrets.access_token) return { ok: false, pesan: "Page Access Token wajib diisi." };
      const res = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/me?fields=id,name&access_token=${encodeURIComponent(ch.secrets.access_token)}`,
      );
      if (!res.ok) return { ok: false, pesan: `Meta menolak: ${await readError(res)}` };
      const j = await res.json();
      return { ok: true, pesan: `Terhubung ke Halaman ${j.name} (${j.id}).`, info: { nama_halaman: j.name ?? "" } };
    }
    if (ch.channel === "email") {
      if (!ch.secrets.api_key) return { ok: false, pesan: "API key Resend wajib diisi." };
      const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${ch.secrets.api_key}` } });
      if (!res.ok) return { ok: false, pesan: `Resend menolak: ${await readError(res)}` };
      return { ok: true, pesan: "API key Resend valid." };
    }
    return { ok: false, pesan: "Saluran tidak dikenal." };
  } catch (e) {
    return { ok: false, pesan: String((e as Error)?.message ?? e) };
  }
}

/** Verifikasi tanda tangan X-Hub-Signature-256 dari Meta. */
export async function verifyMetaSignature(raw: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  const hex = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const expected = header.slice(7);
  if (hex.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
