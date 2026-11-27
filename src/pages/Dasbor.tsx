import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Conversation, Profile, Settings, supabase } from "../lib/supabase";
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

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Ringkasan Layanan Hotline</h1>
          <p className="muted">
            {hariIni()} · Jam layanan petugas {settings?.jam_buka?.slice(0, 5) ?? "08.00"}–{settings?.jam_tutup?.slice(0, 5) ?? "16.00"} WITA
          </p>
        </div>
        <div className="actions">
          <span className={`badge ${settings?.bot_aktif ? "b-ok" : "b-mute"}`} style={{ padding: "8px 12px" }}>
            <span className="dot" style={{ background: settings?.bot_aktif ? "var(--ok)" : "var(--muted)" }} />
            Chatbot {settings?.bot_aktif ? "aktif" : "nonaktif"}
          </span>
          <label className="row small muted">
            Periode
            <select className="input" style={{ width: "auto" }} value={periode} onChange={(e) => setPeriode(e.target.value as "hari")}>
              <option value="hari">Hari ini</option>
              <option value="7">7 hari terakhir</option>
              <option value="30">30 hari terakhir</option>
            </select>
          </label>
          <Link to="/inbox" className="btn">Buka Kotak Masuk</Link>
        </div>
      </header>

      <section className="grid-kpi" aria-label="Indikator utama">
        <div className="kpi">
          <span className="label">Percakapan masuk</span>
          <span className="value">{stats?.total ?? "–"}</span>
          <span className="note" style={{ color: perubahan === null ? undefined : perubahan >= 0 ? "var(--ok)" : "var(--warn)", fontWeight: 600 }}>
            {perubahan === null ? "Belum ada pembanding" : `${perubahan >= 0 ? "▲" : "▼"} ${Math.abs(perubahan)}% ${labelPeriode}`}
          </span>
        </div>
        <div className="kpi">
          <span className="label">Menunggu balasan petugas</span>
          <span className="value" style={{ color: stats?.menunggu ? "var(--warn)" : undefined }}>{stats?.menunggu ?? "–"}</span>
          <span className="note" style={{ color: stats?.menunggu_lama ? "var(--warn)" : undefined, fontWeight: stats?.menunggu_lama ? 600 : 400 }}>
            {stats?.menunggu_lama ? `${stats.menunggu_lama} menunggu > ${batas} menit` : `${stats?.ditangani ?? 0} sedang ditangani`}
          </span>
        </div>
        <div className="kpi">
          <span className="label">Rata-rata respons pertama</span>
          <span className="value">{durasi(stats?.respons_rata_detik)}</span>
          <span className="note">Target ≤ 5 menit</span>
        </div>
        <div className="kpi">
          <span className="label">Dijawab otomatis oleh bot</span>
          <span className="value">{stats ? `${pctBot}%` : "–"}</span>
          <span className="note">{stats ? `${stats.selesai_oleh_bot} dari ${stats.total} percakapan` : ""}</span>
        </div>
        <div className="kpi">
          <span className="label">Kepuasan pemohon</span>
          <span className="value">
            {stats?.rating_rata ? String(stats.rating_rata).replace(".", ",") : "–"}
            <span style={{ fontSize: 16, color: "var(--muted)", fontWeight: 600 }}> / 5</span>
          </span>
          <span className="note">dari {stats?.rating_jumlah ?? 0} penilaian</span>
        </div>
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
                  const h = (n: number) => `${(n / skala) * 180}px`;
                  return (
                    <div key={d.tanggal} className="chart-bar" title={`WhatsApp ${d.whatsapp} · IG/FB ${d.sosmed} · Email ${d.email}`}>
                      <div style={{ height: h(d.whatsapp), background: "var(--wa)", borderRadius: "0 0 3px 3px" }} />
                      <div style={{ height: h(d.sosmed), background: "var(--sos)" }} />
                      <div style={{ height: h(d.email), background: "var(--em)", borderRadius: "3px 3px 0 0" }} />
                    </div>
                  );
                })}
              </div>
              <div className="chart-labels">
                {(stats?.per_hari ?? []).map((d) => (
                  <span key={d.tanggal} style={{ width: 48, textAlign: "center" }}>
                    {new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric" }).format(new Date(d.tanggal + "T12:00:00"))}
                  </span>
                ))}
              </div>
            </div>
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
              <div className="avatar">{inisial(a.nama)}</div>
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
