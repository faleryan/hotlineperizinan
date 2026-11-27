import { FormEvent, useState } from "react";
import { supabase } from "../lib/supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nama, setNama] = useState("");
  const [mode, setMode] = useState<"masuk" | "daftar">("masuk");
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setInfo(null);
    setBusy(true);
    if (mode === "masuk") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setErr(error.message === "Invalid login credentials" ? "Email atau kata sandi salah." : error.message);
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { nama } } });
      if (error) setErr(error.message);
      else if (!data.session) setInfo("Akun dibuat. Periksa email Anda untuk konfirmasi, lalu masuk.");
    }
    setBusy(false);
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark">HP</div>
          <div>
            <b style={{ color: "#0f172a" }}>Hotline Informasi Perizinan</b>
            <span className="muted">DPMPTSP Kabupaten Belu</span>
          </div>
        </div>
        <div>
          <h1 style={{ fontSize: 22 }}>{mode === "masuk" ? "Masuk petugas" : "Daftar akun"}</h1>
          <p className="muted small" style={{ marginTop: 4 }}>
            {mode === "masuk"
              ? "Gunakan akun yang dibuat oleh admin."
              : "Akun pertama otomatis menjadi admin. Akun berikutnya yang mendaftar sendiri harus disetujui admin sebelum bisa membuka data."}
          </p>
        </div>
        {mode === "daftar" && (
          <label className="field">
            Nama lengkap
            <input className="input" value={nama} onChange={(e) => setNama(e.target.value)} required />
          </label>
        )}
        <label className="field">
          Email
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          Kata sandi
          <input className="input" type="password" autoComplete={mode === "masuk" ? "current-password" : "new-password"} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {err && <div className="alert err">{err}</div>}
        {info && <div className="alert ok">{info}</div>}
        <button className="btn" disabled={busy}>{busy ? "Memproses…" : mode === "masuk" ? "Masuk" : "Buat akun"}</button>
        <button type="button" className="btn ghost" onClick={() => setMode(mode === "masuk" ? "daftar" : "masuk")}>
          {mode === "masuk" ? "Belum punya akun? Daftar" : "Sudah punya akun? Masuk"}
        </button>
      </form>
    </div>
  );
}
