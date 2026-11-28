/** Logo SAPA Perizinan Belu: gelembung chat di kotak kuning */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" style={{ flex: "none", display: "block" }}>
      <rect width="32" height="32" rx="9" fill="#F5B301" />
      <path d="M9 10.5A2.5 2.5 0 0 1 11.5 8h9A2.5 2.5 0 0 1 23 10.5v6a2.5 2.5 0 0 1-2.5 2.5H15l-4.2 3.4c-.5.4-1.3 0-1.3-.6V19A2.5 2.5 0 0 1 9 16.5z" fill="#0B1E3A" />
      <circle cx="13" cy="13.5" r="1.2" fill="#F5B301" />
      <circle cx="16" cy="13.5" r="1.2" fill="#F5B301" />
      <circle cx="19" cy="13.5" r="1.2" fill="#F5B301" />
    </svg>
  );
}

export function Brand({ dark = true }: { dark?: boolean }) {
  return (
    <div className="brand">
      <LogoMark />
      <div>
        <b style={{ color: dark ? "#fff" : "var(--ink)" }}>
          SAPA <span style={{ color: dark ? "var(--accent)" : "var(--primary)" }}>Perizinan</span> Belu
        </b>
        <span style={{ color: dark ? "var(--nav-text)" : "var(--muted)" }}>DPMPTSP Kabupaten Belu</span>
      </div>
    </div>
  );
}
