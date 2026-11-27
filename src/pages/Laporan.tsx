import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Channel, Conversation, ConvStatus, Profile, supabase } from "../lib/supabase";
import { CHANNEL_CLASS, CHANNEL_LABEL, downloadCsv, durasi, namaKontak, STATUS_CLASS, STATUS_LABEL, tanggalJam } from "../lib/format";
import { Icon } from "../components/Icon";
import { Field } from "../components/ui";

const isoHari = (d: Date) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);

export default function Laporan() {
  const [dari, setDari] = useState(isoHari(new Date(Date.now() - 29 * 86400e3)));
  const [sampai, setSampai] = useState(isoHari(new Date()));
  const [kanal, setKanal] = useState<Channel | "">("");
  const [status, setStatus] = useState<ConvStatus | "">("");
  const [rows, setRows] = useState<Conversation[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("conversations")
      .select("*, contact:contacts(*)")
      .gte("created_at", `${dari}T00:00:00+08:00`)
      .lte("created_at", `${sampai}T23:59:59+08:00`)
      .order("created_at", { ascending: false })
      .limit(5000);
    if (kanal) q = q.eq("channel", kanal);
    if (status) q = q.eq("status", status);
    const [{ data }, { data: p }] = await Promise.all([q, supabase.from("profiles").select("*")]);
    setRows((data as Conversation[]) ?? []);
    setProfiles(Object.fromEntries(((p as Profile[]) ?? []).map((x) => [x.id, x])));
    setLoading(false);
  }, [dari, sampai, kanal, status]);
  useEffect(() => { muat(); }, [muat]);

  const ringkas = useMemo(() => {
    const respons = rows.filter((r) => r.first_response_at && r.handoff_at).map((r) => (new Date(r.first_response_at!).getTime() - new Date(r.handoff_at!).getTime()) / 1000);
    const rating = rows.filter((r) => r.rating).map((r) => r.rating!);
    const topik = new Map<string, number>();
    rows.forEach((r) => r.topik && topik.set(r.topik, (topik.get(r.topik) ?? 0) + 1));
    return {
      total: rows.length,
      bot: rows.filter((r) => !r.handoff_at).length,
      petugas: rows.filter((r) => r.handoff_at).length,
      respons: respons.length ? respons.reduce((a, b) => a + b, 0) / respons.length : 0,
      rating: rating.length ? (rating.reduce((a, b) => a + b, 0) / rating.length).toFixed(1).replace(".", ",") : "–",
      ratingN: rating.length,
      topik: [...topik.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10),
    };
  }, [rows]);

  const ekspor = () => {
    downloadCsv(`laporan-hotline-${dari}_sd_${sampai}.csv`, [
      ["Tanggal", "Saluran", "Pemohon", "Kontak", "Topik", "Status", "Petugas", "Diteruskan ke petugas", "Respons pertama (detik)", "Ditutup", "Penilaian", "Label"],
      ...rows.map((r) => [
        tanggalJam(r.created_at), CHANNEL_LABEL[r.channel], namaKontak(r.contact), r.contact?.telepon ?? r.contact?.email ?? r.contact?.external_id,
        r.topik, STATUS_LABEL[r.status], r.assigned_to ? profiles[r.assigned_to]?.nama : "", tanggalJam(r.handoff_at),
        r.first_response_at && r.handoff_at ? Math.round((new Date(r.first_response_at).getTime() - new Date(r.handoff_at).getTime()) / 1000) : "",
        tanggalJam(r.closed_at), r.rating ?? "", (r.labels ?? []).join(", "),
      ]),
    ]);
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Laporan</h1>
          <p className="muted">Rekap percakapan untuk evaluasi layanan dan laporan pimpinan.</p>
        </div>
        <div className="actions"><button className="btn" onClick={ekspor} disabled={!rows.length}><Icon name="unduh" size={16} />Unduh CSV</button></div>
      </header>

      <section className="card">
        <div className="form-grid">
          <Field label="Dari tanggal"><input className="input" type="date" value={dari} onChange={(e) => setDari(e.target.value)} /></Field>
          <Field label="Sampai tanggal"><input className="input" type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} /></Field>
          <Field label="Saluran">
            <select className="input" value={kanal} onChange={(e) => setKanal(e.target.value as Channel)}>
              <option value="">Semua</option>
              {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as ConvStatus)}>
              <option value="">Semua</option>
              {(Object.keys(STATUS_LABEL) as ConvStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </Field>
        </div>
      </section>

      <section className="grid-kpi">
        <div className="kpi"><span className="label">Total percakapan</span><span className="value">{ringkas.total}</span></div>
        <div className="kpi"><span className="label">Selesai oleh bot</span><span className="value">{ringkas.bot}</span><span className="note">{ringkas.total ? Math.round((ringkas.bot / ringkas.total) * 100) : 0}% dari total</span></div>
        <div className="kpi"><span className="label">Dilayani petugas</span><span className="value">{ringkas.petugas}</span></div>
        <div className="kpi"><span className="label">Rata-rata respons pertama</span><span className="value">{durasi(ringkas.respons)}</span></div>
        <div className="kpi"><span className="label">Kepuasan</span><span className="value">{ringkas.rating}</span><span className="note">{ringkas.ratingN} penilaian</span></div>
      </section>

      <div className="flex-row">
        <section className="card wide">
          <h2>Daftar percakapan {loading && <span className="small muted">(memuat…)</span>}</h2>
          <div className="table-wrap">
            <table className="tbl" style={{ minWidth: 760 }}>
              <thead><tr><th>Tanggal</th><th>Pemohon</th><th>Saluran</th><th>Topik</th><th>Status</th><th>Petugas</th><th>Nilai</th></tr></thead>
              <tbody>
                {rows.slice(0, 300).map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{tanggalJam(r.created_at)}</td>
                    <td><Link to={`/inbox/${r.id}`}>{namaKontak(r.contact)}</Link></td>
                    <td><span className={`badge ${CHANNEL_CLASS[r.channel]}`}>{CHANNEL_LABEL[r.channel]}</span></td>
                    <td>{r.topik ?? "–"}</td>
                    <td><span className={`badge ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}</span></td>
                    <td>{r.assigned_to ? profiles[r.assigned_to]?.nama : "–"}</td>
                    <td>{r.rating ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 300 && <p className="small muted">Menampilkan 300 dari {rows.length}. Unduh CSV untuk data lengkap.</p>}
          {!rows.length && !loading && <p className="empty">Tidak ada data pada periode ini.</p>}
        </section>
        <section className="card narrow">
          <h2>Topik terbanyak</h2>
          {ringkas.topik.length === 0 && <p className="small muted">Belum ada topik.</p>}
          {ringkas.topik.map(([t, n]) => (
            <div key={t} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="row" style={{ justifyContent: "space-between", fontSize: 13.5 }}><span>{t}</span><b>{n}</b></div>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${(n / ringkas.topik[0][1]) * 100}%` }} /></div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
