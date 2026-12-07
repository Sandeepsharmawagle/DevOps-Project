export default function Header({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
            </svg>
          </div>
          <div>
            <h1 className="brand-title">CloudVault</h1>
            <p className="brand-sub">Simple, secure cloud storage</p>
          </div>
        </div>

        {user && (
          <div className="nav-right">
            <span className="pill">{user.email}</span>
            <button className="btn btn-ghost btn-sm" onClick={onLogout} type="button">
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
