import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth";
import { supabase, Template } from "../lib/supabase";
import { Icon } from "../components/Icon";
import { Field, Modal, useToast } from "../components/ui";

export default function Templates() {
  const { profile } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<Template[]>([]);
  const [edit, setEdit] = useState<Partial<Template> | null>(null);
  const [cari, setCari] = useState("");

  const muat = () => supabase.from("templates").select("*").order("kategori").order("judul").then(({ data }) => setItems((data as Template[]) ?? []));
  useEffect(() => { muat(); }, []);

  const simpan = async () => {
    if (!edit?.judul?.trim() || !edit.isi?.trim()) return toast("Judul dan isi wajib diisi", true);
    const row = { judul: edit.judul.trim(), kategori: edit.kategori?.trim() || null, isi: edit.isi.trim() };
    const { error } = edit.id
      ? await supabase.from("templates").update(row).eq("id", edit.id)
      : await supabase.from("templates").insert({ ...row, created_by: profile?.id });
    if (error) return toast(error.message, true);
    setEdit(null);
    toast("Template disimpan");
    muat();
  };
  const hapus = async (t: Template) => {
    if (!confirm(`Hapus template "${t.judul}"?`)) return;
    await supabase.from("templates").delete().eq("id", t.id);
    muat();
  };

  const tampil = items.filter((t) => !cari || `${t.judul} ${t.isi} ${t.kategori}`.toLowerCase().includes(cari.toLowerCase()));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Template Balasan</h1>
          <p className="muted">Jawaban siap pakai untuk petugas. Tulis <code>{"{nama}"}</code> agar otomatis diganti nama pemohon.</p>
        </div>
        <div className="actions">
          <label className="sr-only" htmlFor="cari-tpl">Cari template</label>
          <input id="cari-tpl" className="input" style={{ width: 240 }} placeholder="Cari template…" value={cari} onChange={(e) => setCari(e.target.value)} />
          <button className="btn" onClick={() => setEdit({})}><Icon name="tambah" size={16} />Template baru</button>
        </div>
      </header>
      <div className="grid-kpi" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
        {tampil.map((t) => (
          <article key={t.id} className="card" style={{ gap: 10 }}>
            <div className="card-head">
              <h3>{t.judul}</h3>
              {t.kategori && <span className="badge b-info">{t.kategori}</span>}
            </div>
            <p style={{ whiteSpace: "pre-wrap", fontSize: 13.5, flex: 1 }}>{t.isi}</p>
            <div className="row">
              <button className="btn secondary sm" onClick={() => setEdit(t)}><Icon name="edit" size={16} />Ubah</button>
              <button className="btn danger sm" onClick={() => hapus(t)}><Icon name="hapus" size={16} />Hapus</button>
            </div>
          </article>
        ))}
      </div>
      {tampil.length === 0 && <p className="empty">Belum ada template.</p>}
      {edit && (
        <Modal title={edit.id ? "Ubah template" : "Template baru"} onClose={() => setEdit(null)}
          footer={<><button className="btn ghost" onClick={() => setEdit(null)}>Batal</button><button className="btn" onClick={simpan}>Simpan</button></>}>
          <div className="form-grid">
            <Field label="Judul"><input className="input" value={edit.judul ?? ""} onChange={(e) => setEdit({ ...edit, judul: e.target.value })} /></Field>
            <Field label="Kategori"><input className="input" value={edit.kategori ?? ""} onChange={(e) => setEdit({ ...edit, kategori: e.target.value })} placeholder="Umum, Status, PBG…" /></Field>
          </div>
          <Field label="Isi pesan"><textarea className="input" style={{ minHeight: 160 }} value={edit.isi ?? ""} onChange={(e) => setEdit({ ...edit, isi: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
