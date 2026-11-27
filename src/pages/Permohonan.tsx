import { ChangeEvent, useCallback, useEffect, useState } from "react";
import Papa from "papaparse";
import { useAuth } from "../lib/auth";
import { Permohonan, supabase } from "../lib/supabase";
import { Icon } from "../components/Icon";
import { Field, Modal, useToast } from "../components/ui";

type Kolom = keyof Omit<Permohonan, "id">;
const KOLOM: { k: Kolom; label: string; alias: string[]; wajib?: boolean }[] = [
  { k: "no_registrasi", label: "No. registrasi", alias: ["no registrasi", "nomor registrasi", "no. registrasi", "no_registrasi", "no permohonan", "nomor permohonan", "no pendaftaran", "nomor pendaftaran", "no_permohonan"], wajib: true },
  { k: "nama_pemohon", label: "Nama pemohon", alias: ["nama pemohon", "nama", "nama_pemohon", "pemohon"] },
  { k: "jenis_izin", label: "Jenis izin", alias: ["jenis izin", "jenis_izin", "izin", "nama izin", "jenis perizinan", "perizinan"] },
  { k: "tahap", label: "Tahap / posisi", alias: ["tahap", "posisi", "proses", "tahapan", "posisi berkas"] },
  { k: "status", label: "Status", alias: ["status", "status permohonan", "keterangan status"] },
  { k: "tanggal_masuk", label: "Tanggal masuk", alias: ["tanggal masuk", "tgl masuk", "tanggal pengajuan", "tanggal_masuk", "tgl pengajuan", "tanggal daftar"] },
  { k: "tanggal_update", label: "Tanggal update", alias: ["tanggal update", "tgl update", "tanggal_update", "terakhir diperbarui", "tanggal proses"] },
  { k: "keterangan", label: "Keterangan", alias: ["keterangan", "catatan", "ket"] },
  { k: "telepon", label: "No. HP pemohon", alias: ["telepon", "no hp", "hp", "no telp", "nomor hp", "no. hp", "no_hp", "whatsapp", "no wa"] },
];

function keTanggal(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

export default function PermohonanPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Permohonan[]>([]);
  const [total, setTotal] = useState(0);
  const [cari, setCari] = useState("");
  const [impor, setImpor] = useState<{ headers: string[]; data: Record<string, string>[]; map: Record<Kolom, string> } | null>(null);
  const [busy, setBusy] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("permohonan").select("*", { count: "exact" }).order("tanggal_update", { ascending: false, nullsFirst: false }).limit(100);
    const k = cari.trim().replace(/[,()%*]/g, " ").trim();
    if (k) q = q.or(`no_registrasi.ilike.%${k}%,nama_pemohon.ilike.%${k}%,jenis_izin.ilike.%${k}%,telepon.ilike.%${k}%`);
    const { data, count } = await q;
    setRows((data as Permohonan[]) ?? []);
    setTotal(count ?? 0);
  }, [cari]);
  useEffect(() => {
    const t = setTimeout(muat, 300);
    return () => clearTimeout(t);
  }, [muat]);

  const pilihFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const headers = res.meta.fields ?? [];
        const map = {} as Record<Kolom, string>;
        for (const kol of KOLOM) {
          map[kol.k] = headers.find((h) => kol.alias.includes(h.trim().toLowerCase())) ?? "";
        }
        setImpor({ headers, data: res.data, map });
      },
      error: (err) => toast(`Gagal membaca file: ${err.message}`, true),
    });
  };

  const jalankanImpor = async () => {
    if (!impor) return;
    if (!impor.map.no_registrasi) return toast("Pilih kolom untuk No. registrasi", true);
    setBusy(true);
    const baris = impor.data
      .map((r) => {
        const o: Record<string, string | null> = {};
        for (const kol of KOLOM) {
          const src = impor.map[kol.k];
          const v = src ? (r[src] ?? "").trim() : "";
          o[kol.k] = kol.k.startsWith("tanggal") ? keTanggal(v) : v || null;
        }
        return o;
      })
      .filter((o) => o.no_registrasi);
    // Hilangkan duplikat dalam file (ambil baris terakhir)
    const unik = [...new Map(baris.map((b) => [b.no_registrasi, b])).values()];
    let ok = 0;
    for (let i = 0; i < unik.length; i += 500) {
      const { error } = await supabase.from("permohonan").upsert(unik.slice(i, i + 500).map((b) => ({ ...b, imported_at: new Date().toISOString() })), { onConflict: "no_registrasi" });
      if (error) {
        setBusy(false);
        return toast(`Gagal pada baris ${i + 1}: ${error.message}`, true);
      }
      ok += Math.min(500, unik.length - i);
    }
    setBusy(false);
    setImpor(null);
    toast(`${ok} data permohonan diimpor/diperbarui`);
    muat();
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Data Permohonan</h1>
          <p className="muted">Dipakai chatbot untuk menjawab “Cek status permohonan”. Impor dari ekspor SiCantik / OSS (format CSV).</p>
        </div>
        <div className="actions">
          <label className="sr-only" htmlFor="cari-perm">Cari permohonan</label>
          <input id="cari-perm" className="input" style={{ width: 260 }} placeholder="Cari no. registrasi, nama, izin…" value={cari} onChange={(e) => setCari(e.target.value)} />
          {isAdmin && (
            <label className="btn">
              <Icon name="unggah" size={16} />Impor CSV
              <input type="file" accept=".csv,text/csv" onChange={pilihFile} className="sr-only" />
            </label>
          )}
        </div>
      </header>
      <div className="alert info">
        File Excel? Buka di Excel lalu <b>Simpan Sebagai › CSV</b>. Data dengan nomor registrasi yang sama akan diperbarui, bukan diduplikasi.
      </div>
      <section className="card">
        <div className="card-head"><h2>{total.toLocaleString("id-ID")} permohonan</h2>{total > 100 && <span className="small muted">Menampilkan 100 terbaru — gunakan pencarian</span>}</div>
        <div className="table-wrap">
          <table className="tbl" style={{ minWidth: 820 }}>
            <thead><tr><th>No. registrasi</th><th>Pemohon</th><th>Jenis izin</th><th>Tahap</th><th>Status</th><th>Masuk</th><th>Update</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono" style={{ fontWeight: 600 }}>{r.no_registrasi}</td>
                  <td>{r.nama_pemohon}<div className="small muted">{r.telepon}</div></td>
                  <td>{r.jenis_izin}</td>
                  <td>{r.tahap}</td>
                  <td>{r.status}</td>
                  <td>{r.tanggal_masuk}</td>
                  <td>{r.tanggal_update}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="empty">Belum ada data. {isAdmin ? "Klik “Impor CSV” untuk memulai." : ""}</p>}
      </section>

      {impor && (
        <Modal title={`Impor ${impor.data.length} baris`} onClose={() => setImpor(null)}
          footer={<><button className="btn ghost" onClick={() => setImpor(null)}>Batal</button><button className="btn" disabled={busy} onClick={jalankanImpor}>{busy ? "Mengimpor…" : "Impor sekarang"}</button></>}>
          <p className="small muted">Cocokkan kolom di file Anda dengan kolom aplikasi. Kolom yang terdeteksi otomatis sudah dipilih.</p>
          <div className="form-grid">
            {KOLOM.map((kol) => (
              <Field key={kol.k} label={`${kol.label}${kol.wajib ? " *" : ""}`}>
                <select className="input" value={impor.map[kol.k]} onChange={(e) => setImpor({ ...impor, map: { ...impor.map, [kol.k]: e.target.value } })}>
                  <option value="">— tidak diimpor —</option>
                  {impor.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </Field>
            ))}
          </div>
          {impor.data[0] && impor.map.no_registrasi && (
            <div className="alert info small">Contoh baris pertama: <b>{impor.data[0][impor.map.no_registrasi]}</b>{impor.map.nama_pemohon ? ` — ${impor.data[0][impor.map.nama_pemohon]}` : ""}</div>
          )}
        </Modal>
      )}
    </>
  );
}
