import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { configured } from "./lib/supabase";
import { Layout } from "./components/Layout";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import Dasbor from "./pages/Dasbor";
import Inbox from "./pages/Inbox";
import Chatbot from "./pages/Chatbot";
import Templates from "./pages/Templates";
import IzinInfoPage from "./pages/IzinInfo";
import PermohonanPage from "./pages/Permohonan";
import Laporan from "./pages/Laporan";
import Pengaturan from "./pages/Pengaturan";

function MenungguPersetujuan() {
  const { signOut, profile, refreshProfile } = useAuth();
  return (
    <div className="login-wrap">
      <div className="login-card">
        <h1 style={{ fontSize: 22 }}>Menunggu persetujuan admin</h1>
        <p className="muted">
          Akun <b>{profile?.email}</b> sudah terdaftar, tetapi belum disetujui. Minta admin membuka Pengaturan › Pengguna lalu klik “Setujui”.
        </p>
        <button className="btn secondary" onClick={refreshProfile}>Periksa lagi</button>
        <button className="btn ghost" onClick={signOut}>Keluar</button>
      </div>
    </div>
  );
}

export default function App() {
  const { session, profile, loading, isAdmin } = useAuth();

  if (!configured) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <h1>Konfigurasi belum lengkap</h1>
          <p className="muted">
            Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di file <code>.env</code> (lokal) atau di Environment
            Variables Vercel, lalu deploy ulang.
          </p>
        </div>
      </div>
    );
  }
  if (loading) return <Loading />;
  if (!session) return <Login />;
  if (!profile) return <Loading />;
  if (!profile.disetujui) return <MenungguPersetujuan />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dasbor />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="inbox/:id" element={<Inbox />} />
        <Route path="chatbot" element={<Chatbot />} />
        <Route path="template" element={<Templates />} />
        <Route path="info-izin" element={<IzinInfoPage />} />
        <Route path="permohonan" element={<PermohonanPage />} />
        <Route path="laporan" element={<Laporan />} />
        <Route path="pengaturan" element={isAdmin ? <Pengaturan /> : <Navigate to="/" />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Route>
    </Routes>
  );
}
