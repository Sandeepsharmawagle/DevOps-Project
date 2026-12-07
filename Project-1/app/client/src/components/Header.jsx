export default function Header({ user, onLogout }) {
  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <div className="brand">
          <div className="brand-mark">3T</div>
          <div>
            <h1 className="brand-title">CloudVault</h1>
            <p className="brand-sub">ALB → Private ECS/EC2 → S3 + SQS → RDS</p>
          </div>
        </div>

        <div className="nav-right">
          <span className="pill">
            <span className="pill-dot" />
            3-Tier AWS Ready
          </span>
          {user && (
            <>
              <span className="pill">{user.email}</span>
              <button className="btn btn-ghost btn-sm" onClick={onLogout} type="button">
                Sign out
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
