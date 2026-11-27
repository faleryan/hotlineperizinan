import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ChannelConfig, supabase } from "../lib/supabase";
import { CHANNEL_LABEL, inisial } from "../lib/format";
import { Icon } from "./Icon";

export function Layout() {
  const { profile, isAdmin, signOut, refreshProfile } = useAuth();
  const [menunggu, setMenunggu] = useState(0);
  const [channels, setChannels] = useState<ChannelConfig[]>([]);

  useEffect(() => {
    const hitung = async () => {
      const { count } = await supabase.from("conversations").select("id", { count: "exact", head: true }).eq("status", "menunggu");
      setMenunggu(count ?? 0);
    };
    hitung();
    supabase.from("channel_config").select("*").then(({ data }) => setChannels((data as ChannelConfig[]) ?? []));
    const sub = supabase
      .channel("layout-conv")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, hitung)
      .subscribe();
    return () => {
      supabase.removeChannel(sub);
    };
  }, []);

  const ubahStatus = async (status: string) => {
    if (!profile) return;
    await supabase.from("profiles").update({ status }).eq("id", profile.id);
    refreshProfile();
  };

  const nav = [
    { to: "/", label: "Dasbor", icon: "dasbor", end: true },
    { to: "/inbox", label: "Kotak Masuk", icon: "inbox", count: menunggu },
    { to: "/chatbot", label: "Alur Chatbot", icon: "bot" },
    { to: "/template", label: "Template Balasan", icon: "template" },
    { to: "/info-izin", label: "Info Izin", icon: "buku" },
    { to: "/permohonan", label: "Data Permohonan", icon: "data" },
    { to: "/laporan", label: "Laporan", icon: "laporan" },
    ...(isAdmin ? [{ to: "/pengaturan", label: "Pengaturan", icon: "setel" }] : []),
  ];

  const aktif = channels.filter((c) => c.aktif);

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Menu utama">
        <div className="brand">
          <div className="brand-mark">HP</div>
          <div>
            <b>Hotline Perizinan</b>
            <span>DPMPTSP Kab. Belu</span>
          </div>
        </div>
        <div className="nav">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? "active" : "")}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {!!n.count && <span className="count">{n.count}</span>}
            </NavLink>
          ))}
        </div>
        <div className="nav-foot">
          <div className="chan-card">
            <b>Saluran</b>
            {channels.length === 0 && <span>Memuat…</span>}
            {channels
              .filter((c) => c.channel !== "facebook" || c.aktif)
              .map((c) => (
                <div className="row" key={c.channel}>
                  <span className="dot" style={{ background: !c.aktif ? "#64748b" : c.status === "terhubung" ? "#4ade80" : c.status === "galat" ? "#f87171" : "#fbbf24" }} />
                  {CHANNEL_LABEL[c.channel]}
                  <span style={{ marginLeft: "auto", fontSize: 12 }}>{!c.aktif ? "nonaktif" : c.status === "terhubung" ? "terhubung" : c.status === "galat" ? "galat" : "belum dicek"}</span>
                </div>
              ))}
            {aktif.length === 0 && channels.length > 0 && isAdmin && (
              <NavLink to="/pengaturan" style={{ color: "#fbd34d", fontWeight: 600 }}>
                Hubungkan WhatsApp →
              </NavLink>
            )}
          </div>
          <div className="user-box">
            <div className="avatar" style={{ background: "#17427a", color: "#fff" }}>{inisial(profile?.nama)}</div>
            <div className="grow">
              <b>{profile?.nama}</b>
              <label className="sr-only" htmlFor="status-saya">Status saya</label>
              <select
                id="status-saya"
                value={profile?.status ?? "aktif"}
                onChange={(e) => ubahStatus(e.target.value)}
                style={{ background: "transparent", color: "#c9d4e3", border: "none", font: "inherit", fontSize: 12.5, padding: 0, cursor: "pointer" }}
              >
                <option value="aktif" style={{ color: "#0f172a" }}>● Aktif menerima chat</option>
                <option value="istirahat" style={{ color: "#0f172a" }}>● Istirahat</option>
                <option value="offline" style={{ color: "#0f172a" }}>● Offline</option>
              </select>
            </div>
            <button className="btn ghost icon-btn" onClick={signOut} aria-label="Keluar" style={{ color: "#c9d4e3" }}>
              <Icon name="keluar" />
            </button>
          </div>
        </div>
      </nav>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
