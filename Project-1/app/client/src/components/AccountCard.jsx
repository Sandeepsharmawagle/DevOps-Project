import { formatBytes } from '../api';

export default function AccountCard({ user, stats }) {
  const joinedDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    : '—';

  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2>Account</h2>
          <p className="muted">Your profile & storage overview</p>
        </div>
        <span className="badge badge-ready">Active</span>
      </div>

      <div className="stats-grid">
        <div className="stat">
          <div className="stat-label">Name</div>
          <div className="stat-value">{user.fullName}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Member Since</div>
          <div className="stat-value">{joinedDate}</div>
        </div>
        <div className="stat stat-full">
          <div className="stat-label">Email</div>
          <div className="stat-value stat-email">{user.email}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Files</div>
          <div className="stat-value">
            {stats.totalFiles} ({stats.readyFiles} ready)
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Storage Used</div>
          <div className="stat-value">{formatBytes(stats.totalBytes)}</div>
        </div>
      </div>
    </div>
  );
}
