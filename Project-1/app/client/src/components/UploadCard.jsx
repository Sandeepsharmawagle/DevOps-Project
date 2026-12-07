import { useRef, useState } from 'react';
import { apiRequest, formatBytes } from '../api';

export default function UploadCard({ onUploaded }) {
  const fileInputRef = useRef(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setStatusMsg({ type: 'error', text: 'Please select a file first.' });
      return;
    }

    setUploading(true);
    setStatusMsg({ type: '', text: '' });

    try {
      const formData = new FormData();
      if (title.trim()) formData.append('title', title.trim());
      if (description.trim()) formData.append('description', description.trim());
      formData.append('file', file);

      await apiRequest('/api/uploads', { method: 'POST', body: formData });
      setTitle('');
      setDescription('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setStatusMsg({ type: 'success', text: 'File uploaded successfully.' });
      await onUploaded();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  }

  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2>Upload File</h2>
          <p className="muted">Add images, documents, or text files to your vault</p>
        </div>
      </div>

      <form className="stack" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="upload-title">Title</label>
          <input
            id="upload-title"
            className="input"
            type="text"
            placeholder="Optional display title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="upload-desc">Notes</label>
          <input
            id="upload-desc"
            className="input"
            type="text"
            placeholder="Optional description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <label
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          {file ? (
            <div>
              <strong>{file.name}</strong>
              <p className="muted">{formatBytes(file.size)} — click to change</p>
            </div>
          ) : (
            <div>
              <strong>Drop a file here or click to browse</strong>
              <p className="muted">PNG, JPG, WEBP, TXT, JSON, CSV, PDF (max 15 MB)</p>
            </div>
          )}
        </label>

        {statusMsg.text && (
          <div className={`alert ${statusMsg.type === 'error' ? 'alert-error' : 'alert-success'}`}>
            {statusMsg.text}
          </div>
        )}

        <button className="btn btn-primary" type="submit" disabled={uploading}>
          {uploading ? 'Uploading...' : 'Upload File'}
        </button>
      </form>
    </div>
  );
}
