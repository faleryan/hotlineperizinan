// Fungsi khusus admin: simpan pengaturan saluran (termasuk token rahasia), uji koneksi, kelola pengguna.
import { admin, corsHeaders, getCaller, json, SUPABASE_URL } from "../_shared/db.ts";
import { Channel, loadChannel, testChannel } from "../_shared/channels.ts";

const CHANNELS: Channel[] = ["whatsapp", "instagram", "facebook", "email"];
const randomHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");

function webhookUrl(channel: Channel, inboundKey?: string | null, provider?: string | null) {
  if (channel === "email") return `${SUPABASE_URL}/functions/v1/email-inbound?key=${inboundKey ?? ""}`;
  const base = `${SUPABASE_URL}/functions/v1/webhook`;
  return channel === "whatsapp" && provider === "360dialog" ? `${base}?key=${inboundKey ?? ""}` : base;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await getCaller(req);
  if (!caller) return json({ error: "Tidak terautentikasi" }, 401);
  if (caller.profile.role !== "admin") return json({ error: "Hanya admin" }, 403);

  const body = await req.json().catch(() => ({}));
  const { action } = body;

  // ---------- Saluran ----------
  if (["channel_info", "save_channel", "test_channel", "rotate_keys", "disconnect"].includes(action)) {
    const channel = body.channel as Channel;
    if (!CHANNELS.includes(channel)) return json({ error: "Saluran tidak valid" }, 400);

    if (action === "save_channel") {
      const { aktif, provider, config, secrets } = body;
      await admin.from("channel_config").update({
        ...(aktif !== undefined ? { aktif } : {}),
        ...(provider !== undefined ? { provider } : {}),
        ...(config ? { config } : {}),
        updated_at: new Date().toISOString(),
      }).eq("channel", channel);
      const patch: Record<string, string> = {};
      for (const k of ["access_token", "api_key", "app_secret"]) {
        if (typeof secrets?.[k] === "string" && secrets[k].trim()) patch[k] = secrets[k].trim();
      }
      if (Object.keys(patch).length) {
        await admin.from("channel_secrets").update({ ...patch, updated_at: new Date().toISOString() }).eq("channel", channel);
      }
    }

    if (action === "rotate_keys") {
      await admin.from("channel_secrets").update({ verify_token: randomHex(), inbound_key: randomHex() }).eq("channel", channel);
    }

    if (action === "disconnect") {
      await admin.from("channel_secrets").update({ access_token: null, api_key: null, app_secret: null }).eq("channel", channel);
      await admin.from("channel_config").update({ aktif: false, status: "belum_terhubung", pesan_status: "Koneksi diputus oleh admin." }).eq("channel", channel);
    }

    if (action === "test_channel") {
      const ch = await loadChannel(channel);
      const hasil = await testChannel(ch, webhookUrl(channel, ch.secrets.inbound_key, ch.provider));
      await admin.from("channel_config").update({
        status: hasil.ok ? "terhubung" : "galat",
        pesan_status: hasil.pesan,
        terakhir_dicek: new Date().toISOString(),
        ...(hasil.info ? { config: { ...ch.config, ...hasil.info } } : {}),
      }).eq("channel", channel);
    }

    const ch = await loadChannel(channel);
    const { data: cfg } = await admin.from("channel_config").select("*").eq("channel", channel).single();
    return json({
      config: cfg,
      verify_token: ch.secrets.verify_token,
      webhook_url: webhookUrl(channel, ch.secrets.inbound_key, ch.provider),
      ada: {
        access_token: !!ch.secrets.access_token,
        api_key: !!ch.secrets.api_key,
        app_secret: !!ch.secrets.app_secret,
      },
    });
  }

  // ---------- Pengguna ----------
  if (action === "create_user") {
    const { email, password, nama, role } = body;
    if (!email || !password || String(password).length < 8) return json({ error: "Email dan kata sandi (min. 8 karakter) wajib diisi" }, 400);
    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { nama, role: role === "admin" ? "admin" : "petugas" },
    });
    if (error) return json({ error: error.message }, 400);
    await admin.from("profiles").update({ nama: nama || email, role: role === "admin" ? "admin" : "petugas", disetujui: true }).eq("id", data.user!.id);
    return json({ ok: true });
  }
  if (action === "reset_password") {
    const { id, password } = body;
    if (!id || !password || String(password).length < 8) return json({ error: "Kata sandi minimal 8 karakter" }, 400);
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }
  if (action === "delete_user") {
    const { id } = body;
    if (id === caller.profile.id) return json({ error: "Tidak bisa menghapus akun sendiri" }, 400);
    const { error } = await admin.auth.admin.deleteUser(id);
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }

  return json({ error: "Aksi tidak dikenal" }, 400);
});
