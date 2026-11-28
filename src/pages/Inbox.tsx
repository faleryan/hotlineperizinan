import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { callFn, Channel, Conversation, Message, Permohonan, Profile, supabase, Template } from "../lib/supabase";
import { CHANNEL_CLASS, CHANNEL_LABEL, inisial, jam, menitSejak, namaKontak, relatif, STATUS_CLASS, STATUS_LABEL, tanggal, tanggalJam } from "../lib/format";
import { Icon } from "../components/Icon";
import { useToast } from "../components/ui";

type Filter = "aktif" | "menunggu" | "saya" | "bot" | "selesai";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "aktif", label: "Semua aktif" },
  { key: "menunggu", label: "Menunggu" },
  { key: "saya", label: "Milik saya" },
  { key: "bot", label: "Dilayani bot" },
  { key: "selesai", label: "Selesai" },
];

export default function Inbox() {
  const { id } = useParams();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { profile } = useAuth();
  const toast = useToast();

  const filter = (sp.get("f") as Filter) || "aktif";
  const [kanal, setKanal] = useState<Channel | "semua">("semua");
  const [cari, setCari] = useState("");
  const [list, setList] = useState<Conversation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);

  const muatList = useCallback(async () => {
    let q = supabase.from("conversations").select("*, contact:contacts(*)").order("last_message_at", { ascending: false }).limit(200);
    if (filter === "aktif") q = q.neq("status", "selesai");
    if (filter === "menunggu") q = q.eq("status", "menunggu");
    if (filter === "bot") q = q.eq("status", "bot");
    if (filter === "selesai") q = q.eq("status", "selesai");
    if (filter === "saya" && profile) q = q.eq("assigned_to", profile.id).neq("status", "selesai");
    const { data } = await q;
    setList((data as Conversation[]) ?? []);
  }, [filter, profile]);

  useEffect(() => {
    muatList();
    supabase.from("profiles").select("*").order("nama").then(({ data }) => setProfiles((data as Profile[]) ?? []));
    supabase.from("templates").select("*").order("judul").then(({ data }) => setTemplates((data as Template[]) ?? []));
    let t: number | undefined;
    const sub = supabase
      .channel("inbox-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () => {
        clearTimeout(t);
        t = window.setTimeout(muatList, 600);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(sub);
      clearTimeout(t);
    };
  }, [muatList]);

  const tampil = useMemo(() => {
    const k = cari.trim().toLowerCase();
    return list.filter(
      (c) =>
        (kanal === "semua" || c.channel === kanal || (kanal === "instagram" && c.channel === "facebook")) &&
        (!k || [c.contact?.nama, c.contact?.telepon, c.contact?.external_id, c.contact?.email, c.topik, c.last_preview].some((v) => v?.toLowerCase().includes(k))),
    );
  }, [list, kanal, cari]);

  const namaPetugas = (pid: string | null) => profiles.find((p) => p.id === pid)?.nama;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Kotak Masuk</h1>
          <p className="muted">Semua percakapan WhatsApp, Instagram/Facebook, dan email dalam satu tempat.</p>
        </div>
      </header>
      <div className="inbox">
        <section className="inbox-list" aria-label="Daftar percakapan">
          <div className="top">
            <label className="sr-only" htmlFor="cari-conv">Cari percakapan</label>
            <input id="cari-conv" className="input" placeholder="Cari nama, nomor, atau topik…" value={cari} onChange={(e) => setCari(e.target.value)} />
            <div className="chips" role="group" aria-label="Filter status">
              {FILTERS.map((f) => (
                <button key={f.key} className={`chip ${filter === f.key ? "on" : ""}`} aria-pressed={filter === f.key} onClick={() => setSp(f.key === "aktif" ? {} : { f: f.key })}>
                  {f.label}
                </button>
              ))}
            </div>
            <label className="row small muted">
              Saluran
              <select className="input" style={{ minHeight: 36, padding: "4px 10px" }} value={kanal} onChange={(e) => setKanal(e.target.value as Channel)}>
                <option value="semua">Semua saluran</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram & Facebook</option>
                <option value="email">Email</option>
              </select>
            </label>
          </div>
          <div className="conv-items">
            {tampil.length === 0 && <p className="empty">Tidak ada percakapan.</p>}
            {tampil.map((c) => (
              <button key={c.id} className={`conv-item ${c.id === id ? "on" : ""}`} onClick={() => nav(`/inbox/${c.id}${sp.toString() ? `?${sp}` : ""}`)}>
                <div className="avatar">{inisial(namaKontak(c.contact))}</div>
                <div className="grow">
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className="name">{namaKontak(c.contact)}</span>
                    <span className="small muted" style={{ flex: "none" }}>{relatif(c.last_message_at)}</span>
                  </div>
                  <div className="prev">{c.last_preview}</div>
                  <div className="row" style={{ marginTop: 6, flexWrap: "wrap", gap: 6 }}>
                    <span className={`badge ${CHANNEL_CLASS[c.channel]}`}>{CHANNEL_LABEL[c.channel]}</span>
                    <span className={`badge ${STATUS_CLASS[c.status]}`}>
                      {c.status === "menunggu" ? `Menunggu ${menitSejak(c.handoff_at)} mnt` : STATUS_LABEL[c.status]}
                    </span>
                    {c.assigned_to && c.status !== "selesai" && <span className="small muted">· {namaPetugas(c.assigned_to)}</span>}
                    {c.unread > 0 && <span className="unread" style={{ marginLeft: "auto" }} aria-label={`${c.unread} belum dibaca`}>{c.unread}</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {id ? (
          <ChatPane key={id} convId={id} profiles={profiles} templates={templates} onChanged={muatList} toast={toast} />
        ) : (
          <div className="chat" style={{ alignItems: "center", justifyContent: "center", padding: 40 }}>
            <div className="empty">
              <Icon name="inbox" size={40} />
              <p style={{ marginTop: 10 }}>Pilih percakapan di sebelah kiri untuk mulai membalas.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function ChatPane({ convId, profiles, templates, onChanged, toast }: {
  convId: string; profiles: Profile[]; templates: Template[]; onChanged: () => void; toast: (t: string, e?: boolean) => void;
}) {
  const { profile } = useAuth();
  const [conv, setConv] = useState<Conversation | null>(null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [teks, setTeks] = useState("");
  const [catatanMode, setCatatanMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const muat = useCallback(async () => {
    const [{ data: c }, { data: m }] = await Promise.all([
      supabase.from("conversations").select("*, contact:contacts(*)").eq("id", convId).single(),
      supabase.from("messages").select("*").eq("conversation_id", convId).order("created_at"),
    ]);
    setConv(c as Conversation);
    setMsgs((m as Message[]) ?? []);
    if ((c as Conversation)?.unread) await supabase.from("conversations").update({ unread: 0 }).eq("id", convId);
  }, [convId]);

  useEffect(() => {
    muat();
    const sub = supabase
      .channel(`chat-${convId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${convId}` }, (p) => {
        setMsgs((prev) => (prev.some((x) => x.id === (p.new as Message).id) ? prev : [...prev, p.new as Message]));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${convId}` }, (p) => {
        setMsgs((prev) => prev.map((x) => (x.id === (p.new as Message).id ? (p.new as Message) : x)));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${convId}` }, (p) => {
        setConv((prev) => (prev ? { ...prev, ...(p.new as Conversation), contact: prev.contact } : prev));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(sub);
    };
  }, [convId, muat]);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  if (!conv) return <div className="chat"><div className="empty">Memuat…</div></div>;

  const jendelaHabis = conv.channel !== "email" && (!conv.last_inbound_at || Date.now() - new Date(conv.last_inbound_at).getTime() > 24 * 36e5);
  const now = new Date().toISOString();

  const ubah = async (patch: Partial<Conversation>, pesan?: string) => {
    const { error } = await supabase.from("conversations").update(patch).eq("id", conv.id);
    if (error) return toast(error.message, true);
    setConv({ ...conv, ...patch });
    if (pesan) {
      await supabase.from("messages").insert({ conversation_id: conv.id, direction: "out", sender: "sistem", body: pesan, status: "catatan" });
    }
    onChanged();
  };

  const ambilAlih = () =>
    ubah({ status: "ditangani", assigned_to: profile!.id, handoff_at: conv.handoff_at ?? now, bot_state: {} }, `${profile!.nama} mengambil alih percakapan.`);

  const kirim = async () => {
    const isi = teks.trim();
    if (!isi || busy) return;
    setBusy(true);
    try {
      if (catatanMode) {
        const { error } = await supabase.from("messages").insert({ conversation_id: conv.id, direction: "out", sender: "sistem", body: `Catatan ${profile!.nama}: ${isi}`, status: "catatan" });
        if (error) throw error;
      } else {
        await callFn("send-message", { action: "send", conversation_id: conv.id, text: isi });
      }
      setTeks("");
      onChanged();
    } catch (e) {
      toast((e as Error).message, true);
    }
    setBusy(false);
  };

  const tutup = async () => {
    if (!confirm("Tutup percakapan ini? Pemohon akan menerima pesan penutup (dan permintaan penilaian bila diaktifkan).")) return;
    try {
      await callFn("send-message", { action: "close", conversation_id: conv.id });
      setConv({ ...conv, status: "selesai" });
      onChanged();
      toast("Percakapan ditutup");
    } catch (e) {
      toast((e as Error).message, true);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      kirim();
    }
  };

  const isiTemplate = (t: Template) => {
    const nama = conv.contact?.nama ?? "Bapak/Ibu";
    setTeks((prev) => (prev ? prev + "\n" : "") + t.isi.replace(/\{nama\}/gi, nama));
    setTplOpen(false);
  };

  return (
    <>
      <section className="chat" aria-label="Percakapan">
        <div className="chat-head">
          <Link to="/inbox" className="btn ghost icon-btn" aria-label="Kembali ke daftar"><Icon name="kembali" /></Link>
          <div className="avatar">{inisial(namaKontak(conv.contact))}</div>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <div style={{ fontWeight: 700 }}>{namaKontak(conv.contact)}</div>
            <div className="row small muted" style={{ flexWrap: "wrap" }}>
              <span className={`badge ${CHANNEL_CLASS[conv.channel]}`}>{CHANNEL_LABEL[conv.channel]}</span>
              <span className={`badge ${STATUS_CLASS[conv.status]}`}>{STATUS_LABEL[conv.status]}</span>
            </div>
          </div>
          <label className="sr-only" htmlFor="tugaskan">Tugaskan ke</label>
          <select id="tugaskan" className="input" style={{ width: "auto", minHeight: 38 }} value={conv.assigned_to ?? ""}
            onChange={(e) => {
              const p = profiles.find((x) => x.id === e.target.value);
              ubah({ assigned_to: e.target.value || null }, p ? `Ditugaskan ke ${p.nama}.` : "Penugasan dilepas.");
            }}>
            <option value="">Belum ditugaskan</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
          </select>
          {(conv.status === "bot" || conv.status === "menunggu") && <button className="btn sm" onClick={ambilAlih}>Ambil alih</button>}
          {conv.status === "ditangani" && (
            <button className="btn secondary sm" onClick={() => ubah({ status: "bot", bot_state: {} }, "Dikembalikan ke chatbot.")}>Kembalikan ke bot</button>
          )}
          {conv.status !== "selesai" ? (
            <button className="btn ok sm" onClick={tutup}><Icon name="cek" size={16} />Selesai</button>
          ) : (
            <button className="btn secondary sm" onClick={() => ubah({ status: "ditangani", closed_at: null, assigned_to: conv.assigned_to ?? profile!.id }, "Percakapan dibuka kembali.")}>Buka kembali</button>
          )}
        </div>

        {conv.status === "menunggu" && (
          <div className="alert warn" style={{ borderRadius: 0 }}>
            Pemohon menunggu petugas sejak {jam(conv.handoff_at)} ({menitSejak(conv.handoff_at)} menit). Balasan pertama Anda otomatis mengambil alih percakapan.
          </div>
        )}
        {conv.status === "bot" && (
          <div className="alert info" style={{ borderRadius: 0 }}>Percakapan ini sedang dilayani chatbot. Klik “Ambil alih” atau langsung balas untuk menghentikan bot.</div>
        )}

        <div className="chat-body" ref={bodyRef}>
          {msgs.map((m, i) => {
            const hariBaru = i === 0 || tanggal(msgs[i - 1].created_at) !== tanggal(m.created_at);
            return (
              <div key={m.id} style={{ display: "contents" }}>
                {hariBaru && <div className="sys-note">{tanggal(m.created_at)}</div>}
                {m.status === "catatan" ? (
                  <div className={`sys-note ${m.body.startsWith("Catatan ") ? "note" : ""}`}>{m.body} · {jam(m.created_at)}</div>
                ) : (
                  <div className={`bubble ${m.direction === "in" ? "in" : m.sender === "bot" ? "bot" : "out"} ${m.status === "gagal" ? "fail" : ""}`}>
                    {m.body}
                    <div className="meta">
                      {m.sender === "bot" && <span>Bot</span>}
                      {m.sender === "petugas" && <span>{profiles.find((p) => p.id === m.agent_id)?.nama ?? "Dari HP"}</span>}
                      <span>{jam(m.created_at)}</span>
                      {m.direction === "out" && <span>{m.status === "dibaca" ? "✓✓ dibaca" : m.status === "sampai" ? "✓✓" : m.status === "gagal" ? "gagal" : "✓"}</span>}
                    </div>
                    {m.error && <div className="small" style={{ color: "var(--danger)", marginTop: 4 }}>{m.error}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="composer">
          {jendelaHabis && !catatanMode && (
            <div className="alert warn">Sudah lebih dari 24 jam sejak pesan terakhir pemohon. Meta tidak mengizinkan pesan bebas di luar jendela 24 jam — pesan baru akan terkirim setelah pemohon menghubungi lagi.</div>
          )}
          <label className="sr-only" htmlFor="balasan">{catatanMode ? "Tulis catatan internal" : "Tulis balasan"}</label>
          <textarea id="balasan" className="input" placeholder={catatanMode ? "Catatan internal (tidak dikirim ke pemohon)…" : "Tulis balasan… (Ctrl+Enter untuk kirim)"}
            value={teks} onChange={(e) => setTeks(e.target.value)} onKeyDown={onKey}
            style={catatanMode ? { background: "var(--warn-soft)" } : undefined} />
          <div className="row" style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
            <div className="row" style={{ flexWrap: "wrap", position: "relative" }}>
              <button className="btn secondary sm" onClick={() => setTplOpen(!tplOpen)} aria-expanded={tplOpen}><Icon name="template" size={16} />Template</button>
              <label className="check small" style={{ fontSize: 13 }}>
                <input type="checkbox" checked={catatanMode} onChange={(e) => setCatatanMode(e.target.checked)} />
                Catatan internal
              </label>
              {tplOpen && (
                <div className="card" style={{ position: "absolute", bottom: 44, left: 0, width: 340, maxHeight: 320, overflowY: "auto", zIndex: 5, padding: 10, gap: 4, boxShadow: "0 10px 30px rgba(15,23,42,.15)" }}>
                  {templates.length === 0 && <p className="small muted">Belum ada template. Tambahkan di menu Template Balasan.</p>}
                  {templates.map((t) => (
                    <button key={t.id} className="btn ghost" style={{ justifyContent: "flex-start", textAlign: "left", whiteSpace: "normal", height: "auto", padding: "8px 10px", flexDirection: "column", alignItems: "flex-start", gap: 2 }} onClick={() => isiTemplate(t)}>
                      <span style={{ color: "var(--ink)" }}>{t.judul}</span>
                      <span className="small muted" style={{ fontWeight: 400 }}>{t.isi.slice(0, 80)}{t.isi.length > 80 ? "…" : ""}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button className="btn" onClick={kirim} disabled={busy || !teks.trim()}>
              <Icon name="kirim" size={16} />{busy ? "Mengirim…" : catatanMode ? "Simpan catatan" : "Kirim"}
            </button>
          </div>
        </div>
      </section>
      <DetailPane conv={conv} onSaved={(patch) => { setConv({ ...conv, ...patch }); onChanged(); }} toast={toast} />
    </>
  );
}

function DetailPane({ conv, onSaved, toast }: { conv: Conversation; onSaved: (p: Partial<Conversation>) => void; toast: (t: string, e?: boolean) => void }) {
  const c = conv.contact!;
  const [nama, setNama] = useState(c.nama ?? "");
  const [topik, setTopik] = useState(conv.topik ?? "");
  const [label, setLabel] = useState((conv.labels ?? []).join(", "));
  const [catatan, setCatatan] = useState(conv.catatan ?? "");
  const [izinNama, setIzinNama] = useState<string[]>([]);
  const [noReg, setNoReg] = useState("");
  const [hasil, setHasil] = useState<Permohonan[] | null>(null);
  const [riwayat, setRiwayat] = useState<Conversation[]>([]);

  useEffect(() => {
    supabase.from("izin_info").select("nama").then(({ data }) => setIzinNama((data ?? []).map((x: { nama: string }) => x.nama)));
    supabase.from("conversations").select("*").eq("contact_id", c.id).neq("id", conv.id).order("created_at", { ascending: false }).limit(5)
      .then(({ data }) => setRiwayat((data as Conversation[]) ?? []));
    // Cocokkan permohonan berdasarkan nomor telepon pemohon
    const digit = (c.telepon ?? c.external_id ?? "").replace(/\D/g, "").slice(-9);
    if (c.channel === "whatsapp" && digit.length >= 8) {
      supabase.from("permohonan").select("*").ilike("telepon", `%${digit}%`).limit(5).then(({ data }) => setHasil((data as Permohonan[]) ?? []));
    }
  }, [c.id, c.channel, c.telepon, c.external_id, conv.id]);

  const simpan = async () => {
    const labels = label.split(",").map((s) => s.trim()).filter(Boolean);
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from("conversations").update({ topik: topik || null, labels, catatan: catatan || null }).eq("id", conv.id),
      supabase.from("contacts").update({ nama: nama || null }).eq("id", c.id),
    ]);
    if (e1 || e2) return toast((e1 ?? e2)!.message, true);
    onSaved({ topik: topik || null, labels, catatan: catatan || null, contact: { ...c, nama: nama || null } });
    toast("Tersimpan");
  };

  const cekPermohonan = async () => {
    if (!noReg.trim()) return;
    const { data } = await supabase.from("permohonan").select("*").ilike("no_registrasi", `%${noReg.trim()}%`).limit(5);
    setHasil((data as Permohonan[]) ?? []);
  };

  return (
    <aside className="detail" aria-label="Detail pemohon">
      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h3>Pemohon</h3>
        <label className="field">Nama<input className="input" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama pemohon" /></label>
        <dl className="kv">
          <dt>{c.channel === "email" ? "Email" : c.channel === "whatsapp" ? "WhatsApp" : "ID akun"}</dt><dd>{c.telepon ?? c.email ?? c.external_id}</dd>
          <dt>Kontak pertama</dt><dd>{tanggal(c.created_at)}</dd>
          <dt>Percakapan ini</dt><dd>{tanggalJam(conv.created_at)}</dd>
          {conv.rating && (<><dt>Penilaian</dt><dd>{"★".repeat(conv.rating)}{"☆".repeat(5 - conv.rating)}</dd></>)}
        </dl>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h3>Klasifikasi</h3>
        <label className="field">Topik
          <input className="input" list="daftar-topik" value={topik} onChange={(e) => setTopik(e.target.value)} placeholder="mis. PBG, NIB, cek status" />
          <datalist id="daftar-topik">
            {[...izinNama, "Cek status permohonan", "Jadwal & lokasi", "Pengaduan layanan", "Konsultasi petugas"].map((t) => <option key={t} value={t} />)}
          </datalist>
        </label>
        <label className="field">Label <span className="hint">Pisahkan dengan koma</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="mendesak, perlu survei" />
        </label>
        <label className="field">Catatan petugas
          <textarea className="input" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Tidak terlihat oleh pemohon" />
        </label>
        <button className="btn secondary" onClick={simpan}>Simpan detail</button>
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h3>Data permohonan</h3>
        <div className="copy-box search">
          <label className="sr-only" htmlFor="cari-noreg">Nomor registrasi</label>
          <input id="cari-noreg" className="input" value={noReg} onChange={(e) => setNoReg(e.target.value)} placeholder="Cari no. registrasi" onKeyDown={(e) => e.key === "Enter" && cekPermohonan()} />
          <button className="btn secondary icon-btn" onClick={cekPermohonan} aria-label="Cari permohonan"><Icon name="cari" /></button>
        </div>
        {hasil && hasil.length === 0 && <p className="small muted">Tidak ada permohonan yang cocok.</p>}
        {hasil?.map((p) => (
          <div key={p.id} className="card" style={{ padding: 12, gap: 6 }}>
            <b className="mono">{p.no_registrasi}</b>
            <span className="small">{p.jenis_izin}</span>
            <span className="small"><span className="muted">Tahap:</span> {p.tahap ?? "-"} · <span className="muted">Status:</span> {p.status ?? "-"}</span>
            {p.nama_pemohon && <span className="small muted">{p.nama_pemohon}</span>}
          </div>
        ))}
      </section>

      {riwayat.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3>Percakapan sebelumnya</h3>
          {riwayat.map((r) => (
            <Link key={r.id} to={`/inbox/${r.id}`} className="small" style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span>{r.topik ?? "Tanpa topik"}</span><span className="muted">{tanggal(r.created_at)}</span>
            </Link>
          ))}
        </section>
      )}
    </aside>
  );
}
