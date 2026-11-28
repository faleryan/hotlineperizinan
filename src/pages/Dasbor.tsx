import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Conversation, Profile, Settings, supabase } from "../lib/supabase";
import { Icon } from "../components/Icon";
import { useAuth } from "../lib/auth";
import { CHANNEL_CLASS, CHANNEL_LABEL, durasi, hariIni, inisial, menitSejak, namaKontak, samarkan } from "../lib/format";

type Stats = {
  total: number; total_sebelumnya: number; menunggu: number; menunggu_lama: number; ditangani: number;
  respons_rata_detik: number; selesai_oleh_bot: number; rating_rata: number | null; rating_jumlah: number;
  per_hari: { tanggal: string; whatsapp: number; sosmed: number; email: number }[];
  topik: { topik: string; jumlah: number }[];
  petugas: { id: string; nama: string; status: string; ditangani: number; respons_detik: number }[];
};

const OFF = 8 * 3600e3; // WITA
function awalHari(hariMundur = 0) {
  const d = new Date(Date.now() + OFF);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - OFF - hariMundur * 86400e3);
}

export default function Dasbor() {
  const { profile } = useAuth();
  const [periode, setPeriode] = useState<"hari" | "7" | "30">("hari");
  const [stats, setStats] = useState<Stats | null>(null);
  const [antrean, setAntrean] = useState<Conversation[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [settings, setSettings] = useState<Settings | null>(null);

  const range = useMemo(() => {
    const from = periode === "hari" ? awalHari(0) : awalHari(Number(periode) - 1);
    return { from: from.toISOString(), to: new Date(Date.now() + 60000).toISOString() };
  }, [periode]);

  const muat = useCallback(async () => {
    const [{ data: s }, { data: q }, { data: p }, { data: st }] = await Promise.all([
      supabase.rpc("dashboard_stats", { p_from: range.from, p_to: range.to }),
      supabase.from("conversations").select("*, contact:contacts(*)").eq("status", "menunggu").order("handoff_at", { ascending: true }).limit(8),
      supabase.from("profiles").select("*"),
      supabase.from("settings").select("*").eq("id", 1).single(),
    ]);
    setStats(s as Stats);
    setAntrean((q as Conversation[]) ?? []);
    setProfiles(Object.fromEntries(((p as Profile[]) ?? []).map((x) => [x.id, x])));
    setSettings(st as Settings);
  }, [range]);

  useEffect(() => {
    muat();
    let t: number | undefined;
    const sub = supabase
      .channel("dasbor")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () => {
        clearTimeout(t);
        t = window.setTimeout(muat, 1500);
      })
      .subscribe();
    const iv = window.setInterval(muat, 60000);
    return () => {
      supabase.removeChannel(sub);
      clearInterval(iv);
      clearTimeout(t);
    };
  }, [muat]);

  const perubahan = stats && stats.total_sebelumnya ? Math.round(((stats.total - stats.total_sebelumnya) / stats.total_sebelumnya) * 100) : null;
  const pctBot = stats && stats.total ? Math.round((stats.selesai_oleh_bot / stats.total) * 100) : 0;
  const maxHari = Math.max(10, ...(stats?.per_hari ?? []).map((d) => d.whatsapp + d.sosmed + d.email));
  const skala = Math.ceil(maxHari / 3 / 5) * 5 * 3; // kelipatan 15 agar garis bantu rapi
  const maxTopik = Math.max(1, ...(stats?.topik ?? []).map((t) => t.jumlah));
  const batas = settings?.batas_tunggu_menit ?? 15;
  const labelPeriode = periode === "hari" ? "dari kemarin" : `dari ${periode} hari sebelumnya`;

  const jamWita = new Date(Date.now() + OFF).getUTCHours();
  const salam = jamWita < 11 ? "Selamat pagi" : jamWita < 15 ? "Selamat siang" : jamWita < 19 ? "Selamat sore" : "Selamat malam";
  const kpi = [
    {
      label: "Percakapan masuk", icon: "chat", warna: "var(--primary)", tint: "var(--primary-soft)",
      value: stats?.total ?? "–",
      note: perubahan === null
        ? <span className="note">Belum ada pembanding</span>
        : <span className="note"><span className={`trend ${perubahan >= 0 ? "up" : "down"}`}>{perubahan >= 0 ? "▲" : "▼"} {Math.abs(perubahan)}%</span> {labelPeriode}</span>,
    },
    {
      label: "Menunggu balasan petugas", icon: "tunggu", warna: "var(--warn)", tint: "var(--warn-soft)",
      value: <span style={{ color: stats?.menunggu ? "var(--warn)" : undefined }}>{stats?.menunggu ?? "–"}</span>,
      note: <span className="note" style={{ color: stats?.menunggu_lama ? "var(--warn)" : undefined, fontWeight: stats?.menunggu_lama ? 600 : 400 }}>
        {stats?.menunggu_lama ? `${stats.menunggu_lama} menunggu > ${batas} menit` : `${stats?.ditangani ?? 0} sedang ditangani`}
      </span>,
    },
    {
      label: "Rata-rata respons pertama", icon: "jam", warna: "var(--teal)", tint: "var(--teal-soft)",
      value: durasi(stats?.respons_rata_detik),
      note: <span className="note">Target ≤ 5 menit</span>,
    },
    {
      label: "Dijawab otomatis oleh bot", icon: "bot", warna: "var(--violet)", tint: "var(--violet-soft)",
      value: stats ? `${pctBot}%` : "–",
      note: <span className="note">{stats ? `${stats.selesai_oleh_bot} dari ${stats.total} percakapan` : ""}</span>,
    },
    {
      label: "Kepuasan pemohon", icon: "bintang", warna: "#d97706", tint: "var(--accent-soft)",
      value: <>{stats?.rating_rata ? String(stats.rating_rata).replace(".", ",") : "–"}<span style={{ fontSize: 16, color: "var(--muted)", fontWeight: 600 }}> / 5</span></>,
      note: <span className="note">dari {stats?.rating_jumlah ?? 0} penilaian</span>,
    },
  ];

  return (
    <>
      <section className="hero" aria-label="Ringkasan hari ini">
        <div>
          <h1>{salam}, {profile?.nama?.split(" ")[0] ?? "Petugas"}</h1>
          <p className="sub">{hariIni()} · Jam layanan petugas {settings?.jam_buka?.slice(0, 5) ?? "08.00"}–{settings?.jam_tutup?.slice(0, 5) ?? "16.00"} WITA</p>
          <div className="hero-stats">
            <span className="hero-pill">
              <span className="dot live" style={{ background: settings?.bot_aktif ? "#4ade80" : "#94a3b8" }} />
              Chatbot {settings?.bot_aktif ? "aktif" : "nonaktif"}
            </span>
            <span className="hero-pill"><Icon name="tunggu" size={15} />{stats?.menunggu ?? 0} menunggu petugas</span>
            <span className="hero-pill"><Icon name="chat" size={15} />{stats?.ditangani ?? 0} sedang ditangani</span>
          </div>
        </div>
        <div className="actions">
          <label className="sr-only" htmlFor="periode">Periode</label>
          <select id="periode" className="input" style={{ width: "auto" }} value={periode} onChange={(e) => setPeriode(e.target.value as "hari")}>
            <option value="hari">Hari ini</option>
            <option value="7">7 hari terakhir</option>
            <option value="30">30 hari terakhir</option>
          </select>
          <Link to="/inbox" className="btn accent"><Icon name="inbox" size={16} />Buka Kotak Masuk</Link>
        </div>
      </section>

      <section className="grid-kpi" aria-label="Indikator utama">
        {kpi.map((k) => (
          <div key={k.label} className="kpi" style={{ ["--kpi-tint" as string]: k.tint }}>
            <span className="kpi-icon" style={{ background: k.tint, color: k.warna }}><Icon name={k.icon} size={20} /></span>
            <span className="label">{k.label}</span>
            <span className="value">{k.value}</span>
            {k.note}
          </div>
        ))}
      </section>

      <div className="flex-row">
        <section className="card wide">
          <div className="card-head">
            <h2>Percakapan 7 hari terakhir per saluran</h2>
            <div className="legend">
              <span><i style={{ background: "var(--wa)" }} />WhatsApp</span>
              <span><i style={{ background: "var(--sos)" }} />IG / FB</span>
              <span><i style={{ background: "var(--em)" }} />Email</span>
            </div>
          </div>
          <div className="chart">
            <div className="chart-axis">
              <span>{skala}</span><span>{(skala * 2) / 3}</span><span>{skala / 3}</span><span>0</span>
            </div>
            <div style={{ flex: 1 }}>
              <div className="chart-area">
                {(stats?.per_hari ?? []).map((d) => {
                  const h = (n: number) => `${(n / skala) * 190}px`;
                  return (
                    <div key={d.tanggal} className="chart-bar" title={`WhatsApp ${d.whatsapp} · IG/FB ${d.sosmed} · Email ${d.email}`}>
                      <div style={{ height: h(d.whatsapp), background: "var(--wa)", borderRadius: "0 0 4px 4px" }} />
                      <div style={{ height: h(d.sosmed), background: "var(--sos)" }} />
                      <div style={{ height: h(d.email), background: "var(--em)", borderRadius: "6px 6px 0 0" }} />
                    </div>
                  );
                })}
              </div>
              <div className="chart-labels">
                {(stats?.per_hari ?? []).map((d) => (
                  <span key={d.tanggal} style={{ flex: 1, textAlign: "center" }}>
                    {new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric" }).format(new Date(d.tanggal + "T12:00:00"))}
                  </span>
                ))}
              </div>
            </div>
          </div>
                  <div className="grid-kpi" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginTop: 4 }}>
            {[
              { l: "WhatsApp", v: (stats?.per_hari ?? []).reduce((a, d) => a + d.whatsapp, 0), c: "var(--wa)", t: "var(--ok-soft)" },
              { l: "Instagram / Facebook", v: (stats?.per_hari ?? []).reduce((a, d) => a + d.sosmed, 0), c: "var(--sos)", t: "var(--sos-soft)" },
              { l: "Email", v: (stats?.per_hari ?? []).reduce((a, d) => a + d.email, 0), c: "var(--em)", t: "var(--em-soft)" },
            ].map((x) => (
              <div key={x.l} style={{ background: x.t, borderRadius: 12, padding: "10px 14px", display: "flex", flexDirection: "column" }}>
                <span className="small" style={{ color: "var(--muted)", fontWeight: 600 }}>{x.l} · 7 hari</span>
                <span style={{ fontSize: 20, fontWeight: 800, color: x.c === "var(--em)" ? "#b45309" : x.c }}>{x.v}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card narrow">
          <h2>Topik paling sering ditanyakan</h2>
          {(stats?.topik ?? []).length === 0 && <p className="muted small">Belum ada data topik pada periode ini.</p>}
          {(stats?.topik ?? []).map((t) => (
            <div key={t.topik} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="row" style={{ justifyContent: "space-between", fontSize: 13.5 }}>
                <span>{t.topik}</span>
                <b>{t.jumlah}</b>
              </div>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${(t.jumlah / maxTopik) * 100}%` }} /></div>
            </div>
          ))}
        </section>
      </div>

      <div className="flex-row">
        <section className="card wide">
          <div className="card-head">
            <h2>Antrean menunggu petugas</h2>
            <Link to="/inbox?f=menunggu" className="small" style={{ fontWeight: 600 }}>Lihat semua</Link>
          </div>
          {antrean.length === 0 ? (
            <p className="empty">Tidak ada antrean. Semua pertanyaan sudah dilayani.</p>
          ) : (
            <div className="table-wrap">
              <table className="tbl" style={{ minWidth: 620 }}>
                <thead>
                  <tr><th>Pemohon</th><th>Saluran</th><th>Topik</th><th>Menunggu</th><th>Petugas</th><th><span className="sr-only">Aksi</span></th></tr>
                </thead>
                <tbody>
                  {antrean.map((c) => {
                    const mnt = menitSejak(c.handoff_at ?? c.created_at);
                    return (
                      <tr key={c.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{namaKontak(c.contact)}</div>
                          <div className="small muted">{samarkan(c.contact?.telepon) || c.contact?.email || ""}</div>
                        </td>
                        <td><span className={`badge ${CHANNEL_CLASS[c.channel]}`}>{CHANNEL_LABEL[c.channel]}</span></td>
                        <td>{c.topik ?? "–"}</td>
                        <td style={{ fontWeight: 600, color: mnt > batas ? "var(--warn)" : undefined }}>{mnt} mnt</td>
                        <td style={{ color: c.assigned_to ? undefined : "var(--warn)" }}>{c.assigned_to ? profiles[c.assigned_to]?.nama : "Belum ditugaskan"}</td>
                        <td style={{ textAlign: "right" }}><Link to={`/inbox/${c.id}`} className="btn secondary sm">Balas</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card narrow">
          <h2>Kinerja petugas</h2>
          {(stats?.petugas ?? []).map((a) => (
            <div key={a.id} className="row" style={{ gap: 12, padding: "8px 0", borderBottom: "1px solid var(--border-soft)" }}>
              <div className="avatar">
                {inisial(a.nama)}
                <span className="st" style={{ background: a.status === "aktif" ? "var(--wa)" : a.status === "istirahat" ? "var(--em)" : "#94a3b8" }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{a.nama}</div>
                <div className="small muted">{a.ditangani} ditangani · respons {durasi(a.respons_detik)}</div>
              </div>
              <span className={`badge ${a.status === "aktif" ? "b-ok" : a.status === "istirahat" ? "b-warn" : "b-mute"}`}>
                {a.status === "aktif" ? "Aktif" : a.status === "istirahat" ? "Istirahat" : "Offline"}
              </span>
            </div>
          ))}
          <p className="small muted">
            {settings?.auto_assign ? "Percakapan baru dibagi otomatis ke petugas berstatus Aktif dengan antrean paling sedikit." : "Pembagian otomatis nonaktif — petugas mengambil percakapan sendiri."}
          </p>
        </section>
      </div>
    </>
  );
}
