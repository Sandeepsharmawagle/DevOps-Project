import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api';
import Header from './components/Header';
import AuthView from './components/AuthView';
import AccountCard from './components/AccountCard';
import UploadCard from './components/UploadCard';
import UploadsGallery from './components/UploadsGallery';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState({ totalFiles: 0, totalBytes: 0, readyFiles: 0 });
  const [uploads, setUploads] = useState([]);

  const loadDashboard = useCallback(async () => {
    try {
      const [{ user: me, stats: meStats }, { uploads: list }] = await Promise.all([
        apiRequest('/api/auth/me'),
        apiRequest('/api/uploads')
      ]);
      setUser(me);
      setStats(meStats);
      setUploads(list);
    } catch {
      setUser(null);
      setUploads([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Poll gently while any uploaded object is waiting on the SQS worker
  useEffect(() => {
    const hasProcessing = uploads.some((u) => u.status === 'PROCESSING');
    if (!hasProcessing) return undefined;
    const timer = setTimeout(loadDashboard, 2000);
    return () => clearTimeout(timer);
  }, [uploads, loadDashboard]);

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setUploads([]);
  }

  async function handleDelete(id) {
    await apiRequest(`/api/uploads/${id}`, { method: 'DELETE' });
    await loadDashboard();
  }

  return (
    <>
      <Header user={user} onLogout={handleLogout} />
      <main className="container main">
        {loading ? (
          <p className="muted" style={{ textAlign: 'center', paddingTop: 40 }}>
            Loading...
          </p>
        ) : !user ? (
          <AuthView onAuthenticated={loadDashboard} />
        ) : (
          <>
            <div className="grid-2">
              <AccountCard user={user} stats={stats} />
              <UploadCard onUploaded={loadDashboard} />
            </div>
            <UploadsGallery
              uploads={uploads}
              onRefresh={loadDashboard}
              onDelete={handleDelete}
            />
          </>
        )}
      </main>
    </>
  );
}
