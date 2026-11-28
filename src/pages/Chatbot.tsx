import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import { IzinInfo, MenuItem, Settings, supabase } from "../lib/supabase";
import { Icon } from "../components/Icon";
import { Field, Loading, useToast } from "../components/ui";
import { LogoMark } from "../components/Logo";

const AKSI: { v: MenuItem["aksi"]; label: string; hint: string }[] = [
  { v: "teks", label: "Kirim teks jawaban", hint: "Bot membalas dengan isi teks di bawah." },
  { v: "submenu", label: "Buka sub-menu", hint: "Menampilkan pilihan turunan. Isi = kalimat pembuka sub-menu." },
  { v: "info_izin", label: "Daftar info izin", hint: "Menampilkan daftar dari menu Info Izin, lengkap dengan persyaratannya." },
  { v: "cek_status", label: "Cek status permohonan", hint: "Bot meminta nomor registrasi lalu mencarinya di Data Permohonan." },
  { v: "petugas", label: "Teruskan ke petugas", hint: "Percakapan masuk antrean petugas." },
];
const FOOTER = "Ketik 0 untuk menu utama, atau 9 untuk bicara dengan petugas.";

export default function Chatbot() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [izin, setIzin] = useState<IzinInfo[]>([]);

  const muat = useCallback(async () => {
    const [{ data: m }, { data: s }, { data: i }] = await Promise.all([
      supabase.from("bot_menu").select("*").order("urutan"),
      supabase.from("settings").select("*").eq("id", 1).single(),
      supabase.from("izin_info").select("*").eq("aktif", true).order("urutan"),
    ]);
    setMenu((m as MenuItem[]) ?? []);
    setSettings(s as Settings);
    setIzin((i as IzinInfo[]) ?? []);
  }, []);
  useEffect(() => { muat(); }, [muat]);

  if (!settings) return <Loading />;

  const simpanSettings = async (patch: Partial<Settings>) => {
    const { error } = await supabase.from("settings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) return toast(error.message, true);
    setSettings({ ...settings, ...patch });
    toast("Pengaturan bot disimpan");
  };

  const tambah = async (parent_id: string | null) => {
    const saudara = menu.filter((x) => x.parent_id === parent_id);
    const { error } = await supabase.from("bot_menu").insert({ parent_id, judul: "Pilihan baru", aksi: "teks", isi: "", urutan: saudara.length + 1 });
    if (error) return toast(error.message, true);
    muat();
  };

  const pindah = async (item: MenuItem, arah: -1 | 1) => {
    const saudara = menu.filter((x) => x.parent_id === item.parent_id).sort((a, b) => a.urutan - b.urutan);
    const idx = saudara.findIndex((x) => x.id === item.id);
    const lain = saudara[idx + arah];
    if (!lain) return;
    await Promise.all([
      supabase.from("bot_menu").update({ urutan: lain.urutan }).eq("id", item.id),
      supabase.from("bot_menu").update({ urutan: item.urutan }).eq("id", lain.id),
    ]);
    muat();
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Alur Chatbot</h1>
          <p className="muted">Atur menu otomatis yang membalas pemohon di WhatsApp, Instagram, dan Facebook. Email selalu langsung ke petugas.</p>
        </div>
        <div className="actions">
          <label className="check">
            <input type="checkbox" checked={settings.bot_aktif} disabled={!isAdmin} onChange={(e) => simpanSettings({ bot_aktif: e.target.checked })} />
            Chatbot aktif
          </label>
        </div>
      </header>
      {!isAdmin && <div className="alert info">Hanya admin yang dapat mengubah alur chatbot. Anda tetap bisa mencoba simulasinya.</div>}

      <div className="flex-row" style={{ alignItems: "flex-start" }}>
        <div className="wide" style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <PesanBot settings={settings} disabled={!isAdmin} onSave={simpanSettings} />
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Menu utama</h2>
                <p className="small muted">Pemohon membalas dengan angka. Angka 0 = kembali ke menu, 9 = petugas (selalu tersedia).</p>
              </div>
              {isAdmin && <button className="btn secondary sm" onClick={() => tambah(null)}><Icon name="tambah" size={16} />Tambah pilihan</button>}
            </div>
            <MenuTree items={menu} parent={null} disabled={!isAdmin} onChanged={muat} onAdd={tambah} onMove={pindah} toast={toast} />
          </section>
        </div>
        <div className="narrow" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2>Simulasi percakapan</h2>
          <p className="small muted">Coba alur di sini tanpa mengirim pesan WhatsApp sungguhan.</p>
          <Simulasi menu={menu.filter((m) => m.aktif)} settings={settings} izin={izin} />
        </div>
      </div>
    </>
  );
}

function PesanBot({ settings, disabled, onSave }: { settings: Settings; disabled: boolean; onSave: (p: Partial<Settings>) => void }) {
  const [f, setF] = useState(settings);
  useEffect(() => { setF(settings); }, [settings]);
  const fields: [keyof Settings, string, string][] = [
    ["pesan_sambutan", "Pesan sambutan", "Dikirim sekali di awal percakapan, sebelum daftar menu."],
    ["pesan_menu_penutup", "Kalimat di bawah menu", ""],
    ["pesan_handoff", "Saat diteruskan ke petugas (jam layanan)", ""],
    ["pesan_luar_jam", "Saat diteruskan di luar jam layanan", "Jam layanan diatur di Pengaturan › Umum."],
  ];
  return (
    <section className="card">
      <h2>Pesan otomatis</h2>
      <div className="form-grid">
        {fields.map(([k, label, hint]) => (
          <Field key={k} label={label} hint={hint || undefined}>
            <textarea className="input" disabled={disabled} value={String(f[k] ?? "")} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      {!disabled && (
        <div>
          <button className="btn" onClick={() => onSave({ pesan_sambutan: f.pesan_sambutan, pesan_menu_penutup: f.pesan_menu_penutup, pesan_handoff: f.pesan_handoff, pesan_luar_jam: f.pesan_luar_jam })}>
            Simpan pesan
          </button>
        </div>
      )}
    </section>
  );
}

function MenuTree(props: {
  items: MenuItem[]; parent: string | null; disabled: boolean; onChanged: () => void;
  onAdd: (p: string | null) => void; onMove: (i: MenuItem, a: -1 | 1) => void; toast: (t: string, e?: boolean) => void;
}) {
  const anak = props.items.filter((x) => x.parent_id === props.parent).sort((a, b) => a.urutan - b.urutan);
  if (!anak.length) return <p className="small muted">Belum ada pilihan.</p>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {anak.map((it, i) => <MenuNode key={it.id} item={it} no={i + 1} {...props} />)}
    </div>
  );
}

function MenuNode({ item, no, ...p }: { item: MenuItem; no: number } & Parameters<typeof MenuTree>[0]) {
  const [f, setF] = useState(item);
  const [ubah, setUbah] = useState(false);
  useEffect(() => { setF(item); }, [item]);
  const aksi = AKSI.find((a) => a.v === f.aksi);

  const simpan = async () => {
    const { error } = await supabase.from("bot_menu").update({ judul: f.judul, aksi: f.aksi, isi: f.isi, topik: f.topik, aktif: f.aktif }).eq("id", item.id);
    if (error) return p.toast(error.message, true);
    setUbah(false);
    p.toast("Pilihan menu disimpan");
    p.onChanged();
  };
  const hapus = async () => {
    if (!confirm(`Hapus pilihan "${item.judul}" beserta sub-menunya?`)) return;
    await supabase.from("bot_menu").delete().eq("id", item.id);
    p.onChanged();
  };

  return (
    <div className="menu-node" style={{ opacity: item.aktif ? 1 : 0.6 }}>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <span className="menu-num">{no}</span>
        <b style={{ flex: 1, minWidth: 140 }}>{item.judul}</b>
        <span className="badge b-info">{AKSI.find((a) => a.v === item.aksi)?.label}</span>
        {!item.aktif && <span className="badge b-mute">Nonaktif</span>}
        {!p.disabled && (
          <>
            <button className="btn ghost icon-btn sm" aria-label="Naikkan" onClick={() => p.onMove(item, -1)}><Icon name="atas" size={16} /></button>
            <button className="btn ghost icon-btn sm" aria-label="Turunkan" onClick={() => p.onMove(item, 1)}><Icon name="bawah" size={16} /></button>
            <button className="btn ghost icon-btn sm" aria-label="Ubah" onClick={() => setUbah(!ubah)}><Icon name="edit" size={16} /></button>
            <button className="btn ghost icon-btn sm" aria-label="Hapus" onClick={hapus}><Icon name="hapus" size={16} /></button>
          </>
        )}
      </div>
      {!ubah && item.isi && <p className="small muted" style={{ whiteSpace: "pre-wrap" }}>{item.isi}</p>}
      {ubah && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="form-grid">
            <Field label="Judul pilihan"><input className="input" value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} /></Field>
            <Field label="Aksi" hint={aksi?.hint}>
              <select className="input" value={f.aksi} onChange={(e) => setF({ ...f, aksi: e.target.value as MenuItem["aksi"] })}>
                {AKSI.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
              </select>
            </Field>
          </div>
          {f.aksi !== "petugas" && (
            <Field label={f.aksi === "teks" ? "Isi jawaban" : "Kalimat pembuka"}>
              <textarea className="input" value={f.isi ?? ""} onChange={(e) => setF({ ...f, isi: e.target.value })} />
            </Field>
          )}
          <div className="form-grid">
            <Field label="Topik untuk laporan" hint="Dicatat otomatis saat pemohon memilih menu ini."><input className="input" value={f.topik ?? ""} onChange={(e) => setF({ ...f, topik: e.target.value })} /></Field>
            <label className="check" style={{ alignSelf: "end", paddingBottom: 10 }}>
              <input type="checkbox" checked={f.aktif} onChange={(e) => setF({ ...f, aktif: e.target.checked })} />Tampilkan di menu
            </label>
          </div>
          <div className="row"><button className="btn sm" onClick={simpan}>Simpan</button><button className="btn ghost sm" onClick={() => { setF(item); setUbah(false); }}>Batal</button></div>
        </div>
      )}
      {item.aksi === "submenu" && (
        <div className="children">
          <MenuTree {...p} parent={item.id} />
          {!p.disabled && <div><button className="btn ghost sm" onClick={() => p.onAdd(item.id)}><Icon name="tambah" size={16} />Tambah sub-pilihan</button></div>}
        </div>
      )}
    </div>
  );
}

/* ---------- Simulasi chatbot di browser (meniru logika Edge Function) ---------- */
type Bubble = { dari: "pemohon" | "bot"; teks: string };
type St = { sambut: boolean; node: string | null; menunggu: "no_registrasi" | "izin" | null; petugas: boolean };

function Simulasi({ menu, settings, izin }: { menu: MenuItem[]; settings: Settings; izin: IzinInfo[] }) {
  const [chat, setChat] = useState<Bubble[]>([]);
  const [st, setSt] = useState<St>({ sambut: false, node: null, menunggu: null, petugas: false });
  const [input, setInput] = useState("");
  const [mengetik, setMengetik] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat, mengetik]);

  const anak = (pid: string | null) => menu.filter((m) => m.parent_id === pid).sort((a, b) => a.urutan - b.urutan);
  const daftar = (xs: { judul?: string; nama?: string }[]) => xs.map((x, i) => `${i + 1}. ${x.judul ?? x.nama}`).join("\n");

  const jawab = async (t: string, s: St): Promise<[string, St]> => {
    if (s.petugas) return ["(Percakapan sudah diteruskan ke petugas — bot berhenti membalas.)", s];
    if (!s.sambut || t === "0" || /^menu$/i.test(t)) {
      return [[s.sambut ? "Menu utama:" : settings.pesan_sambutan, "", daftar(anak(null)), "", settings.pesan_menu_penutup].join("\n"), { ...s, sambut: true, node: null, menunggu: null }];
    }
    if (t === "9") return [settings.pesan_handoff, { ...s, petugas: true }];
    if (s.menunggu === "no_registrasi") {
      const { data: p } = await supabase.from("permohonan").select("*").ilike("no_registrasi", t).maybeSingle();
      if (!p) return [`Nomor registrasi "${t}" tidak ditemukan. Periksa kembali penulisannya lalu kirim ulang.\n\n${FOOTER}`, s];
      return [[`Status permohonan ${p.no_registrasi}`, p.jenis_izin && `Jenis izin: ${p.jenis_izin}`, p.tahap && `Tahap: ${p.tahap}`, p.status && `Status: ${p.status}`, "", FOOTER].filter((x) => x !== null && x !== undefined).join("\n"), { ...s, menunggu: null }];
    }
    if (s.menunggu === "izin") {
      const it = izin[parseInt(t) - 1];
      if (!it) return [`Pilihan tidak dikenali. Balas dengan angka:\n${daftar(izin)}\n\n${FOOTER}`, s];
      const rincian = [it.waktu_proses && `Waktu proses: ${it.waktu_proses}`, it.biaya && `Biaya: ${it.biaya}`, it.dasar_hukum && `Dasar hukum: ${it.dasar_hukum}`].filter(Boolean).join("\n");
      return [[`*${it.nama}*`, `Persyaratan:\n${it.persyaratan}`, rincian, it.keterangan, `Ketik angka lain untuk melihat izin lainnya.\n${FOOTER}`].filter(Boolean).join("\n\n"), s];
    }
    const items = anak(s.node);
    const item = /^\d+$/.test(t) ? items[parseInt(t) - 1] : undefined;
    if (!item) return [`Mohon maaf, pilihan tidak dikenali. Silakan balas dengan angka:\n${daftar(items)}\n\n${FOOTER}`, s];
    switch (item.aksi) {
      case "submenu": return [[item.isi || item.judul, "", daftar(anak(item.id)), "", FOOTER].join("\n"), { ...s, node: item.id }];
      case "info_izin": return [[item.isi || "Pilih jenis izin:", "", daftar(izin), "", FOOTER].join("\n"), { ...s, menunggu: "izin" }];
      case "cek_status": return [`${item.isi || "Silakan kirim nomor registrasi permohonan Anda."}\n\n${FOOTER}`, { ...s, menunggu: "no_registrasi" }];
      case "petugas": return [settings.pesan_handoff, { ...s, petugas: true }];
      default: return [`${item.isi ?? ""}\n\n${FOOTER}`, s];
    }
  };

  const kirim = async () => {
    const t = input.trim();
    if (!t || mengetik) return;
    setInput("");
    setChat((c) => [...c, { dari: "pemohon", teks: t }]);
    setMengetik(true);
    try {
      const [[balas, baru]] = await Promise.all([jawab(t, st), new Promise((r) => setTimeout(r, 450))]);
      setSt(baru);
      setChat((c) => [...c, { dari: "bot", teks: balas }]);
    } catch (e) {
      setChat((c) => [...c, { dari: "bot", teks: `(Simulasi gagal: ${(e as Error).message})` }]);
    } finally {
      setMengetik(false);
    }
  };

  return (
    <div className="phone">
      <div className="phone-top">
        <LogoMark size={34} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{settings.nama_layanan}</div>
          <div style={{ fontSize: 11.5, opacity: 0.85 }}>Simulasi</div>
        </div>
        <button className="btn ghost sm" style={{ color: "#fff" }} onClick={() => { setChat([]); setSt({ sambut: false, node: null, menunggu: null, petugas: false }); }}>Ulang</button>
      </div>
      <div className="phone-body" ref={ref}>
        {chat.length === 0 && <div className="sys-note">Ketik pesan apa saja, misalnya “halo”, untuk memulai.</div>}
        {chat.map((b, i) => <div key={i} className={`bubble ${b.dari === "bot" ? "bot" : "out"}`}>{b.teks}</div>)}
        {mengetik && <div className="typing" aria-label="Bot sedang mengetik"><i /><i /><i /></div>}
      </div>
      <form className="phone-input" onSubmit={(e) => { e.preventDefault(); kirim(); }}>
        <label className="sr-only" htmlFor="sim-input">Pesan simulasi</label>
        <input id="sim-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ketik pesan" />
        <button className="btn sm" aria-label="Kirim"><Icon name="kirim" size={16} /></button>
      </form>
    </div>
  );
}
