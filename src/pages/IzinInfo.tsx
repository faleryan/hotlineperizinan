import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth";
import { IzinInfo, supabase } from "../lib/supabase";
import { Icon } from "../components/Icon";
import { Field, Modal, useToast } from "../components/ui";

export default function IzinInfoPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<IzinInfo[]>([]);
  const [edit, setEdit] = useState<Partial<IzinInfo> | null>(null);

  const muat = () => supabase.from("izin_info").select("*").order("urutan").then(({ data }) => setItems((data as IzinInfo[]) ?? []));
  useEffect(() => { muat(); }, []);

  const simpan = async () => {
    if (!edit?.nama?.trim()) return toast("Nama izin wajib diisi", true);
    const row = {
      nama: edit.nama.trim(), persyaratan: edit.persyaratan ?? "", waktu_proses: edit.waktu_proses || null, biaya: edit.biaya || null,
      dasar_hukum: edit.dasar_hukum || null, keterangan: edit.keterangan || null, urutan: Number(edit.urutan ?? items.length + 1), aktif: edit.aktif ?? true,
      updated_at: new Date().toISOString(),
    };
    const { error } = edit.id ? await supabase.from("izin_info").update(row).eq("id", edit.id) : await supabase.from("izin_info").insert(row);
    if (error) return toast(error.message, true);
    setEdit(null);
    toast("Info izin disimpan");
    muat();
  };
  const hapus = async (i: IzinInfo) => {
    if (!confirm(`Hapus info "${i.nama}"?`)) return;
    await supabase.from("izin_info").delete().eq("id", i.id);
    muat();
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Info Izin</h1>
          <p className="muted">Basis informasi persyaratan yang dikirim chatbot saat pemohon memilih “Info persyaratan izin”.</p>
        </div>
        {isAdmin && <div className="actions"><button className="btn" onClick={() => setEdit({ aktif: true })}><Icon name="tambah" size={16} />Jenis izin baru</button></div>}
      </header>
      {items.some((i) => i.persyaratan.includes("[ISI")) && (
        <div className="alert warn">Beberapa info izin masih berisi tanda [ISI …]. Lengkapi dengan data resmi sebelum chatbot diaktifkan untuk publik.</div>
      )}
      <section className="card">
        <div className="table-wrap">
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead><tr><th>No</th><th>Jenis izin</th><th>Persyaratan</th><th>Waktu proses</th><th>Biaya</th><th>Status</th>{isAdmin && <th><span className="sr-only">Aksi</span></th>}</tr></thead>
            <tbody>
              {items.map((i, n) => (
                <tr key={i.id}>
                  <td>{n + 1}</td>
                  <td style={{ fontWeight: 600 }}>{i.nama}</td>
                  <td style={{ whiteSpace: "pre-wrap", maxWidth: 380 }}>{i.persyaratan.length > 180 ? i.persyaratan.slice(0, 180) + "…" : i.persyaratan}</td>
                  <td>{i.waktu_proses}</td>
                  <td>{i.biaya}</td>
                  <td><span className={`badge ${i.aktif ? "b-ok" : "b-mute"}`}>{i.aktif ? "Tampil" : "Disembunyikan"}</span></td>
                  {isAdmin && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button className="btn ghost icon-btn sm" aria-label={`Ubah ${i.nama}`} onClick={() => setEdit(i)}><Icon name="edit" size={16} /></button>
                      <button className="btn ghost icon-btn sm" aria-label={`Hapus ${i.nama}`} onClick={() => hapus(i)}><Icon name="hapus" size={16} /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items.length === 0 && <p className="empty">Belum ada data.</p>}
      </section>
      {edit && (
        <Modal title={edit.id ? "Ubah info izin" : "Jenis izin baru"} onClose={() => setEdit(null)}
          footer={<><button className="btn ghost" onClick={() => setEdit(null)}>Batal</button><button className="btn" onClick={simpan}>Simpan</button></>}>
          <div className="form-grid">
            <Field label="Nama izin"><input className="input" value={edit.nama ?? ""} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} /></Field>
            <Field label="Urutan di menu"><input className="input" type="number" min={1} value={edit.urutan ?? items.length + 1} onChange={(e) => setEdit({ ...edit, urutan: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Persyaratan" hint="Tulis satu syarat per baris, misalnya “1. Fotokopi KTP”."><textarea className="input" style={{ minHeight: 160 }} value={edit.persyaratan ?? ""} onChange={(e) => setEdit({ ...edit, persyaratan: e.target.value })} /></Field>
          <div className="form-grid">
            <Field label="Waktu proses"><input className="input" value={edit.waktu_proses ?? ""} onChange={(e) => setEdit({ ...edit, waktu_proses: e.target.value })} /></Field>
            <Field label="Biaya / retribusi"><input className="input" value={edit.biaya ?? ""} onChange={(e) => setEdit({ ...edit, biaya: e.target.value })} /></Field>
          </div>
          <Field label="Dasar hukum"><input className="input" value={edit.dasar_hukum ?? ""} onChange={(e) => setEdit({ ...edit, dasar_hukum: e.target.value })} /></Field>
          <Field label="Keterangan tambahan"><textarea className="input" value={edit.keterangan ?? ""} onChange={(e) => setEdit({ ...edit, keterangan: e.target.value })} /></Field>
          <label className="check"><input type="checkbox" checked={edit.aktif ?? true} onChange={(e) => setEdit({ ...edit, aktif: e.target.checked })} />Tampilkan di chatbot</label>
        </Modal>
      )}
    </>
  );
}
