import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../lib/auth";
import { callFn, Channel, ChannelConfig, Profile, Settings, supabase } from "../lib/supabase";
import { tanggalJam } from "../lib/format";
import { Icon } from "../components/Icon";
import { CopyBox, Field, Loading, Modal, useToast } from "../components/ui";

type Tab = "umum" | "whatsapp" | "sosmed" | "email" | "pengguna";
const TABS: { k: Tab; label: string }[] = [
  { k: "umum", label: "Umum & jam layanan" },
  { k: "whatsapp", label: "WhatsApp" },
  { k: "sosmed", label: "Instagram & Facebook" },
  { k: "email", label: "Email" },
  { k: "pengguna", label: "Pengguna" },
];

export default function Pengaturan() {
  const [tab, setTab] = useState<Tab>("whatsapp");
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Pengaturan</h1>
          <p className="muted">Koneksi saluran, jam layanan, dan akun petugas.</p>
        </div>
      </header>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} className={tab === t.k ? "on" : ""} onClick={() => setTab(t.k)}>{t.label}</button>
        ))}
      </div>
      <div key={tab} className="tab-panel" role="tabpanel">
      {tab === "umum" && <Umum />}
      {tab === "whatsapp" && <WhatsApp />}
      {tab === "sosmed" && (
        <div className="flex-row" style={{ alignItems: "flex-start" }}>
          <div className="wide" style={{ flex: "1 1 420px" }}><MetaMessenger channel="instagram" /></div>
          <div className="wide" style={{ flex: "1 1 420px" }}><MetaMessenger channel="facebook" /></div>
        </div>
      )}
      {tab === "email" && <Email />}
      {tab === "pengguna" && <Pengguna />}
      </div>
    </>
  );
}

/* =================== UMUM =================== */
const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

function Umum() {
  const toast = useToast();
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => { supabase.from("settings").select("*").eq("id", 1).single().then(({ data }) => setS(data as Settings)); }, []);
  if (!s) return <Loading />;

  const simpan = async () => {
    const { id: _id, ...rest } = s;
    void _id;
    const { error } = await supabase.from("settings").update({ ...rest, updated_at: new Date().toISOString() }).eq("id", 1);
    toast(error ? error.message : "Pengaturan disimpan", !!error);
  };
  const toggleHari = (n: number) => setS({ ...s, hari_layanan: s.hari_layanan.includes(n) ? s.hari_layanan.filter((x) => x !== n) : [...s.hari_layanan, n].sort() });

  return (
    <div className="flex-row" style={{ alignItems: "flex-start" }}>
      <section className="card wide">
        <h2>Identitas & jam layanan</h2>
        <div className="form-grid">
          <Field label="Nama instansi"><input className="input" value={s.nama_instansi} onChange={(e) => setS({ ...s, nama_instansi: e.target.value })} /></Field>
          <Field label="Nama layanan"><input className="input" value={s.nama_layanan} onChange={(e) => setS({ ...s, nama_layanan: e.target.value })} /></Field>
          <Field label="Jam buka petugas"><input className="input" type="time" value={s.jam_buka.slice(0, 5)} onChange={(e) => setS({ ...s, jam_buka: e.target.value })} /></Field>
          <Field label="Jam tutup petugas"><input className="input" type="time" value={s.jam_tutup.slice(0, 5)} onChange={(e) => setS({ ...s, jam_tutup: e.target.value })} /></Field>
          <Field label="Zona waktu">
            <select className="input" value={s.zona_waktu} onChange={(e) => setS({ ...s, zona_waktu: e.target.value })}>
              <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
              <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
              <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
            </select>
          </Field>
          <Field label="Batas waktu tunggu (menit)" hint="Antrean di atas batas ini ditandai di dasbor.">
            <input className="input" type="number" min={1} value={s.batas_tunggu_menit} onChange={(e) => setS({ ...s, batas_tunggu_menit: Number(e.target.value) })} />
          </Field>
        </div>
        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend className="field" style={{ marginBottom: 8 }}>Hari layanan</legend>
          <div className="chips">
            {HARI.map((h, i) => (
              <button key={h} type="button" className={`chip ${s.hari_layanan.includes(i + 1) ? "on" : ""}`} aria-pressed={s.hari_layanan.includes(i + 1)} onClick={() => toggleHari(i + 1)}>{h}</button>
            ))}
          </div>
        </fieldset>
        <label className="check"><input type="checkbox" checked={s.auto_assign} onChange={(e) => setS({ ...s, auto_assign: e.target.checked })} />
          <span>Bagikan percakapan otomatis ke petugas yang berstatus Aktif<br /><span className="small muted">Petugas dengan antrean paling sedikit mendapat percakapan berikutnya.</span></span>
        </label>
        <label className="check"><input type="checkbox" checked={s.minta_rating} onChange={(e) => setS({ ...s, minta_rating: e.target.checked })} />
          <span>Minta penilaian kepuasan (1–5) saat percakapan ditutup</span>
        </label>
        <div><button className="btn" onClick={simpan}>Simpan pengaturan</button></div>
      </section>
      <section className="card narrow">
        <h2>Pesan penutup</h2>
        <Field label="Saat percakapan ditutup"><textarea className="input" value={s.pesan_tutup} onChange={(e) => setS({ ...s, pesan_tutup: e.target.value })} /></Field>
        <Field label="Permintaan penilaian"><textarea className="input" value={s.pesan_rating} onChange={(e) => setS({ ...s, pesan_rating: e.target.value })} /></Field>
        <p className="small muted">Pesan sambutan dan menu chatbot diatur di halaman Alur Chatbot.</p>
        <div><button className="btn secondary" onClick={simpan}>Simpan</button></div>
      </section>
    </div>
  );
}

/* =================== SALURAN (dipakai bersama) =================== */
type Info = { config: ChannelConfig; verify_token: string; webhook_url: string; ada: { access_token: boolean; api_key: boolean; app_secret: boolean } };

function useChannel(channel: Channel) {
  const toast = useToast();
  const [info, setInfo] = useState<Info | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async (action: string, extra: Record<string, unknown> = {}, sukses?: string) => {
    setBusy(action);
    try {
      const r = await callFn<Info>("admin", { action, channel, ...extra });
      setInfo(r);
      if (sukses) toast(sukses);
      return r;
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }, [channel, toast]);
  useEffect(() => { run("channel_info"); }, [run]);
  return { info, busy, run };
}

function StatusKoneksi({ cfg }: { cfg: ChannelConfig }) {
  const cls = !cfg.aktif ? "b-mute" : cfg.status === "terhubung" ? "b-ok" : cfg.status === "galat" ? "b-danger" : "b-warn";
  const label = !cfg.aktif ? "Nonaktif" : cfg.status === "terhubung" ? "Terhubung" : cfg.status === "galat" ? "Galat" : "Belum diuji";
  return (
    <div className={`alert ${cfg.status === "terhubung" && cfg.aktif ? "ok" : cfg.status === "galat" ? "err" : "info"}`} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div className="row"><span className={`badge ${cls}`}>{label}</span>{cfg.terakhir_dicek && <span className="small">Dicek {tanggalJam(cfg.terakhir_dicek)}</span>}</div>
      {cfg.pesan_status && <span>{cfg.pesan_status}</span>}
    </div>
  );
}

function SecretInput({ label, ada, value, onChange, hint }: { label: string; ada: boolean; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <input className="input" type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={ada ? "•••••••• tersimpan — kosongkan bila tidak diubah" : "Belum diisi"} />
    </Field>
  );
}

/* =================== WHATSAPP =================== */
function WhatsApp() {
  const { info, busy, run } = useChannel("whatsapp");
  const [provider, setProvider] = useState("360dialog");
  const [aktif, setAktif] = useState(false);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [sec, setSec] = useState({ access_token: "", api_key: "", app_secret: "" });

  useEffect(() => {
    if (!info) return;
    setProvider(info.config.provider ?? "360dialog");
    setAktif(info.config.aktif);
    setCfg(info.config.config ?? {});
  }, [info]);

  if (!info) return <Loading />;

  const simpan = async () => {
    const r = await run("save_channel", { aktif, provider, config: cfg, secrets: sec }, "Pengaturan WhatsApp disimpan");
    if (r) setSec({ access_token: "", api_key: "", app_secret: "" });
  };
  const uji = async () => {
    await run("save_channel", { aktif, provider, config: cfg, secrets: sec });
    setSec({ access_token: "", api_key: "", app_secret: "" });
    await run("test_channel", {}, "Pengujian selesai — lihat status koneksi");
  };

  return (
    <div className="flex-row" style={{ alignItems: "flex-start" }}>
      <section className="card wide">
        <div className="card-head">
          <h2>Koneksi nomor WhatsApp</h2>
          <label className="check"><input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />Aktifkan saluran WhatsApp</label>
        </div>
        <StatusKoneksi cfg={info.config} />
        {info.config.config?.nomor_tampil && <p className="small">Nomor terhubung: <b>{info.config.config.nomor_tampil}</b> {info.config.config.nama_terverifikasi && `· ${info.config.config.nama_terverifikasi}`}</p>}

        <fieldset style={{ border: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          <legend className="field" style={{ marginBottom: 8 }}>Cara koneksi</legend>
          {[
            { v: "360dialog", t: "Nomor yang sudah ada — lewat mitra resmi 360dialog (Coexistence)", d: "Nomor tetap bisa dipakai di aplikasi WhatsApp Business di HP. Riwayat chat tidak hilang. Disarankan." },
            { v: "meta", t: "Meta WhatsApp Cloud API langsung", d: "Untuk nomor baru, atau nomor yang sudah dihapus dari aplikasi WhatsApp. Gratis biaya mitra, tetapi nomor tidak bisa dipakai di aplikasi HP." },
          ].map((o) => (
            <label key={o.v} className="check" style={{ border: `1px solid ${provider === o.v ? "var(--primary)" : "var(--border)"}`, background: provider === o.v ? "var(--primary-soft)" : "#fff", borderRadius: 10, padding: 12 }}>
              <input type="radio" name="provider" checked={provider === o.v} onChange={() => setProvider(o.v)} />
              <span><b>{o.t}</b><br /><span className="small muted">{o.d}</span></span>
            </label>
          ))}
        </fieldset>

        {provider === "360dialog" ? (
          <>
            <SecretInput label="API key 360dialog (D360-API-KEY)" ada={info.ada.api_key} value={sec.api_key} onChange={(v) => setSec({ ...sec, api_key: v })}
              hint="Didapat di 360dialog Client Hub › nomor Anda › Generate API key." />
            <CopyBox label="URL webhook (terisi otomatis saat Uji koneksi)" value={info.webhook_url} />
          </>
        ) : (
          <>
            <div className="form-grid">
              <Field label="Phone Number ID" hint="Meta App › WhatsApp › API Setup"><input className="input mono" value={cfg.phone_number_id ?? ""} onChange={(e) => setCfg({ ...cfg, phone_number_id: e.target.value.trim() })} /></Field>
              <Field label="WhatsApp Business Account ID" hint="Untuk berlangganan webhook otomatis"><input className="input mono" value={cfg.waba_id ?? ""} onChange={(e) => setCfg({ ...cfg, waba_id: e.target.value.trim() })} /></Field>
            </div>
            <SecretInput label="Access token permanen (System User)" ada={info.ada.access_token} value={sec.access_token} onChange={(v) => setSec({ ...sec, access_token: v })}
              hint="Business Settings › System Users › Generate token, izin whatsapp_business_messaging & whatsapp_business_management." />
            <SecretInput label="App Secret (disarankan)" ada={info.ada.app_secret} value={sec.app_secret} onChange={(v) => setSec({ ...sec, app_secret: v })}
              hint="App Settings › Basic. Dipakai untuk memastikan webhook benar-benar dari Meta." />
            <CopyBox label="Callback URL (tempel di Meta › WhatsApp › Configuration)" value={info.webhook_url} />
            <CopyBox label="Verify token" value={info.verify_token} />
          </>
        )}

        <div className="row" style={{ flexWrap: "wrap" }}>
          <button className="btn" onClick={simpan} disabled={!!busy}>{busy === "save_channel" ? "Menyimpan…" : "Simpan"}</button>
          <button className="btn secondary" onClick={uji} disabled={!!busy}>{busy === "test_channel" ? "Menguji…" : "Simpan & uji koneksi"}</button>
          <button className="btn ghost" onClick={() => confirm("Buat ulang verify token & kunci webhook? URL/token di Meta atau 360dialog harus diperbarui.") && run("rotate_keys", {}, "Token webhook dibuat ulang")} disabled={!!busy}>Buat ulang token webhook</button>
          <button className="btn danger" onClick={() => confirm("Putuskan koneksi WhatsApp? Token akan dihapus dan saluran dinonaktifkan.") && run("disconnect", {}, "Koneksi diputus")} disabled={!!busy}>Putuskan</button>
        </div>
      </section>

      <section className="card narrow">
        <h2>Langkah menghubungkan</h2>
        {provider === "360dialog" ? (
          <ol className="steps">
            <li>Pastikan nomor dinas sudah memakai aplikasi <b>WhatsApp Business</b> versi terbaru (≥ 2.24.17) dan aktif minimal 7 hari.</li>
            <li>Daftar di <b>hub.360dialog.com</b> memakai akun Facebook instansi.</li>
            <li>Pilih <b>“Connect your existing WhatsApp Business app”</b>, masukkan nomor, lalu pindai kode QR dari aplikasi di HP. Setujui sinkronisasi riwayat chat.</li>
            <li>Di Client Hub, buat <b>API key</b> untuk nomor tersebut, tempel di kolom kiri.</li>
            <li>Centang <b>Aktifkan saluran</b>, lalu klik <b>Simpan &amp; uji koneksi</b> — URL webhook didaftarkan otomatis.</li>
            <li>Kirim “halo” dari HP lain ke nomor dinas untuk mencoba.</li>
          </ol>
        ) : (
          <ol className="steps">
            <li>Buat aplikasi di <b>developers.facebook.com</b> (tipe Business) dan tambahkan produk <b>WhatsApp</b>.</li>
            <li>Tambahkan nomor di <b>API Setup</b>. Nomor tidak boleh terdaftar di aplikasi WhatsApp mana pun (hapus akun dulu bila perlu — riwayat chat hilang).</li>
            <li>Salin <b>Phone Number ID</b> dan <b>WABA ID</b>, buat token permanen lewat System User.</li>
            <li>Di <b>WhatsApp › Configuration › Webhook</b>, tempel Callback URL dan Verify token dari kolom kiri, lalu <b>subscribe</b> ke field <code>messages</code>.</li>
            <li>Klik <b>Simpan &amp; uji koneksi</b>.</li>
          </ol>
        )}
        <div className="alert warn small">
          Aturan Meta: petugas hanya bisa membalas bebas dalam <b>24 jam</b> sejak pesan terakhir pemohon. Biaya percakapan dari Meta/mitra dapat berlaku — cek tarif terbaru mitra Anda.
        </div>
      </section>
    </div>
  );
}

/* =================== INSTAGRAM / FACEBOOK =================== */
function MetaMessenger({ channel }: { channel: "instagram" | "facebook" }) {
  const { info, busy, run } = useChannel(channel);
  const [aktif, setAktif] = useState(false);
  const [sec, setSec] = useState({ access_token: "", app_secret: "" });
  useEffect(() => { if (info) setAktif(info.config.aktif); }, [info]);
  if (!info) return <section className="card"><Loading /></section>;
  const nama = channel === "instagram" ? "Instagram (Direct Message)" : "Facebook Messenger";

  const simpanUji = async () => {
    await run("save_channel", { aktif, provider: "meta", secrets: sec });
    setSec({ access_token: "", app_secret: "" });
    await run("test_channel", {}, "Pengujian selesai");
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>{nama}</h2>
        <label className="check"><input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />Aktif</label>
      </div>
      <StatusKoneksi cfg={info.config} />
      <SecretInput label="Page Access Token" ada={info.ada.access_token} value={sec.access_token} onChange={(v) => setSec({ ...sec, access_token: v })}
        hint={channel === "instagram" ? "Token Halaman Facebook yang tertaut ke akun Instagram Profesional dinas." : "Token Halaman Facebook dinas (izin pages_messaging)."} />
      <SecretInput label="App Secret (disarankan)" ada={info.ada.app_secret} value={sec.app_secret} onChange={(v) => setSec({ ...sec, app_secret: v })} />
      <CopyBox label="Callback URL" value={info.webhook_url} />
      <CopyBox label="Verify token" value={info.verify_token} />
      <ol className="steps">
        <li>Di aplikasi Meta yang sama, tambahkan produk <b>{channel === "instagram" ? "Instagram" : "Messenger"}</b>.</li>
        <li>Atur webhook dengan Callback URL &amp; Verify token di atas, subscribe field <code>messages</code>.</li>
        <li>Buat Page Access Token, tempel di atas, lalu klik Simpan &amp; uji.</li>
      </ol>
      <div className="row"><button className="btn" onClick={simpanUji} disabled={!!busy}>{busy ? "Memproses…" : "Simpan & uji koneksi"}</button>
        <button className="btn danger sm" onClick={() => confirm("Putuskan koneksi?") && run("disconnect", {}, "Koneksi diputus")} disabled={!!busy}>Putuskan</button></div>
    </section>
  );
}

/* =================== EMAIL =================== */
function Email() {
  const { info, busy, run } = useChannel("email");
  const [aktif, setAktif] = useState(false);
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [apiKey, setApiKey] = useState("");
  useEffect(() => { if (info) { setAktif(info.config.aktif); setCfg(info.config.config ?? {}); } }, [info]);
  if (!info) return <Loading />;

  const simpanUji = async () => {
    await run("save_channel", { aktif, provider: "resend", config: cfg, secrets: { api_key: apiKey } });
    setApiKey("");
    await run("test_channel", {}, "Pengujian selesai");
  };

  return (
    <div className="flex-row" style={{ alignItems: "flex-start" }}>
      <section className="card wide">
        <div className="card-head">
          <h2>Email layanan</h2>
          <label className="check"><input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />Aktif</label>
        </div>
        <StatusKoneksi cfg={info.config} />
        <h3>Pengiriman balasan (Resend)</h3>
        <div className="form-grid">
          <Field label="Email pengirim" hint="Domain harus sudah diverifikasi di Resend, mis. hotline@dpmptsp.belukab.go.id"><input className="input" type="email" value={cfg.email_pengirim ?? ""} onChange={(e) => setCfg({ ...cfg, email_pengirim: e.target.value.trim() })} /></Field>
          <Field label="Nama pengirim"><input className="input" value={cfg.nama_pengirim ?? ""} onChange={(e) => setCfg({ ...cfg, nama_pengirim: e.target.value })} placeholder="SAPA Perizinan Belu" /></Field>
        </div>
        <SecretInput label="API key Resend" ada={info.ada.api_key} value={apiKey} onChange={setApiKey} />
        <h3>Penerimaan email masuk</h3>
        <CopyBox label="URL webhook email masuk" value={info.webhook_url} />
        <p className="small muted">
          Arahkan email masuk ke URL ini memakai layanan penerusan email (mis. Mailgun Routes, Cloudflare Email Workers, atau Make/Zapier).
          Format yang diterima: JSON <code>{'{ "from", "subject", "text" }'}</code> atau form-data gaya Mailgun.
        </p>
        <div className="row"><button className="btn" onClick={simpanUji} disabled={!!busy}>{busy ? "Memproses…" : "Simpan & uji koneksi"}</button>
          <button className="btn ghost" onClick={() => confirm("Buat ulang kunci webhook email?") && run("rotate_keys", {}, "Kunci dibuat ulang")} disabled={!!busy}>Buat ulang kunci</button></div>
      </section>
      <section className="card narrow">
        <h2>Catatan</h2>
        <p className="small">Email tidak dilayani chatbot — setiap email baru langsung masuk antrean petugas. Balasan dikirim sebagai “Re: subjek asli”.</p>
      </section>
    </div>
  );
}

/* =================== PENGGUNA =================== */
function Pengguna() {
  const { profile: saya } = useAuth();
  const toast = useToast();
  const [list, setList] = useState<Profile[]>([]);
  const [baru, setBaru] = useState<{ nama: string; email: string; password: string; role: string } | null>(null);
  const [reset, setReset] = useState<{ id: string; nama: string; password: string } | null>(null);

  const muat = () => supabase.from("profiles").select("*").order("nama").then(({ data }) => setList((data as Profile[]) ?? []));
  useEffect(() => { muat(); }, []);

  const ubah = async (id: string, patch: Partial<Profile>) => {
    const { error } = await supabase.from("profiles").update(patch).eq("id", id);
    if (error) toast(error.message, true);
    muat();
  };
  const tambah = async () => {
    try {
      await callFn("admin", { action: "create_user", ...baru });
      toast("Akun petugas dibuat");
      setBaru(null);
      muat();
    } catch (e) { toast((e as Error).message, true); }
  };
  const simpanReset = async () => {
    try {
      await callFn("admin", { action: "reset_password", id: reset!.id, password: reset!.password });
      toast("Kata sandi diperbarui");
      setReset(null);
    } catch (e) { toast((e as Error).message, true); }
  };
  const hapus = async (p: Profile) => {
    if (!confirm(`Hapus akun ${p.nama}? Tindakan ini tidak bisa dibatalkan.`)) return;
    try { await callFn("admin", { action: "delete_user", id: p.id }); toast("Akun dihapus"); muat(); } catch (e) { toast((e as Error).message, true); }
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Akun petugas</h2>
        <button className="btn" onClick={() => setBaru({ nama: "", email: "", password: "", role: "petugas" })}><Icon name="tambah" size={16} />Tambah petugas</button>
      </div>
      <div className="table-wrap">
        <table className="tbl" style={{ minWidth: 640 }}>
          <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th><span className="sr-only">Aksi</span></th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td style={{ fontWeight: 600 }}>
                  {p.nama}
                  {p.id === saya?.id && <span className="badge b-info" style={{ marginLeft: 8 }}>Anda</span>}
                  {!p.disetujui && <span className="badge b-warn" style={{ marginLeft: 8 }}>Belum disetujui</span>}
                </td>
                <td>{p.email}</td>
                <td>
                  <label className="sr-only" htmlFor={`role-${p.id}`}>Peran {p.nama}</label>
                  <select id={`role-${p.id}`} className="input" style={{ minHeight: 36, width: "auto" }} value={p.role} disabled={p.id === saya?.id} onChange={(e) => ubah(p.id, { role: e.target.value as Profile["role"] })}>
                    <option value="petugas">Petugas</option><option value="admin">Admin</option>
                  </select>
                </td>
                <td>
                  <label className="sr-only" htmlFor={`st-${p.id}`}>Status {p.nama}</label>
                  <select id={`st-${p.id}`} className="input" style={{ minHeight: 36, width: "auto" }} value={p.status} onChange={(e) => ubah(p.id, { status: e.target.value as Profile["status"] })}>
                    <option value="aktif">Aktif</option><option value="istirahat">Istirahat</option><option value="offline">Offline</option>
                  </select>
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {!p.disetujui && <button className="btn ok sm" onClick={() => ubah(p.id, { disetujui: true })}><Icon name="cek" size={16} />Setujui</button>}
                  <button className="btn ghost sm" onClick={() => setReset({ id: p.id, nama: p.nama, password: "" })}><Icon name="kunci" size={16} />Ganti sandi</button>
                  {p.id !== saya?.id && <button className="btn ghost icon-btn sm" aria-label={`Hapus ${p.nama}`} onClick={() => hapus(p)}><Icon name="hapus" size={16} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {baru && (
        <Modal title="Tambah petugas" onClose={() => setBaru(null)}
          footer={<><button className="btn ghost" onClick={() => setBaru(null)}>Batal</button><button className="btn" onClick={tambah}>Buat akun</button></>}>
          <div className="form-grid">
            <Field label="Nama lengkap"><input className="input" value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} /></Field>
            <Field label="Email"><input className="input" type="email" value={baru.email} onChange={(e) => setBaru({ ...baru, email: e.target.value })} /></Field>
            <Field label="Kata sandi awal" hint="Minimal 8 karakter. Sampaikan langsung ke petugas."><input className="input" type="text" autoComplete="off" value={baru.password} onChange={(e) => setBaru({ ...baru, password: e.target.value })} /></Field>
            <Field label="Peran">
              <select className="input" value={baru.role} onChange={(e) => setBaru({ ...baru, role: e.target.value })}><option value="petugas">Petugas</option><option value="admin">Admin</option></select>
            </Field>
          </div>
        </Modal>
      )}
      {reset && (
        <Modal title={`Ganti kata sandi — ${reset.nama}`} onClose={() => setReset(null)}
          footer={<><button className="btn ghost" onClick={() => setReset(null)}>Batal</button><button className="btn" onClick={simpanReset}>Simpan</button></>}>
          <Field label="Kata sandi baru" hint="Minimal 8 karakter."><input className="input" type="text" autoComplete="off" value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} /></Field>
        </Modal>
      )}
    </section>
  );
}
