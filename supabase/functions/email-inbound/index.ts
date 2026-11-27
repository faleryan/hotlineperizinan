// Webhook email masuk. URL: https://<project-ref>.supabase.co/functions/v1/email-inbound?key=<kunci>
// Menerima JSON { from, name?, subject, text } atau form-data gaya Mailgun (sender, from, subject, stripped-text / body-plain).
import { admin } from "../_shared/db.ts";
import { prosesMasuk } from "../_shared/inbound.ts";

function alamat(s: string) {
  const m = s.match(/<([^>]+)>/);
  return (m ? m[1] : s).trim().toLowerCase();
}
function namaDari(s: string) {
  const m = s.match(/^\s*"?([^"<]+?)"?\s*</);
  return m ? m[1].trim() : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const key = new URL(req.url).searchParams.get("key");
  const { data: sec } = await admin.from("channel_secrets").select("inbound_key").eq("channel", "email").single();
  if (!key || key !== sec?.inbound_key) return new Response("Forbidden", { status: 403 });

  let from = "", subject = "", text = "", name: string | null = null;
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    const b = await req.json();
    from = b.from?.email ?? b.from ?? b.sender ?? "";
    name = b.from?.name ?? b.name ?? null;
    subject = b.subject ?? "";
    text = b.text ?? b["stripped-text"] ?? b.plain ?? "";
  } else {
    const f = await req.formData();
    from = String(f.get("from") ?? f.get("sender") ?? "");
    subject = String(f.get("subject") ?? "");
    text = String(f.get("stripped-text") ?? f.get("body-plain") ?? f.get("text") ?? "");
  }
  if (!from) return new Response("from wajib", { status: 400 });

  await prosesMasuk({
    channel: "email",
    external_id: alamat(from),
    email: alamat(from),
    nama: name ?? namaDari(from),
    text: (subject ? `Subjek: ${subject}\n\n` : "") + text.trim().slice(0, 8000),
    subjek: subject || null,
  });
  return new Response("ok", { status: 200 });
});
