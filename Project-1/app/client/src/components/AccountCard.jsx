import { formatBytes } from '../api';

export default function AccountCard({ user, stats }) {
  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2>Account</h2>
          <p className="muted">Stored in private RDS PostgreSQL</p>
        </div>
        <span className="badge badge-ready">RDS Active</span>
      </div>

      <div className="stats-grid">
        <div className="stat">
          <div className="stat-label">Name</div>
          <div className="stat-value">{user.fullName}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Email</div>
          <div className="stat-value">{user.email}</div>
        </div>
        <div className="stat">
          <div className="stat-label">S3 Objects</div>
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
