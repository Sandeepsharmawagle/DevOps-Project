import { useMemo, useState } from 'react';
import { formatBytes } from '../api';

function StatusBadge({ status }) {
  const label =
    status === 'READY' ? 'Ready' : status === 'FAILED' ? 'Failed' : 'Processing';
  const cls =
    status === 'READY'
      ? 'badge-ready'
      : status === 'FAILED'
        ? 'badge-failed'
        : 'badge-processing';
  return <span className={`badge ${cls}`}>{label}</span>;
}

function ItemPreview({ item, onPreview }) {
  if (item.mimeType.startsWith('image/')) {
    return (
      <img
        src={item.contentUrl}
        alt={item.title}
        loading="lazy"
        className="preview-clickable"
        onClick={() => onPreview(item)}
      />
    );
  }
  if (item.previewText) {
    return (
      <pre className="preview-clickable" onClick={() => onPreview(item)}>
        {item.previewText}
      </pre>
    );
  }
  return (
    <div className="file-tag">
      <div>
        <strong>{item.mimeType}</strong>
      </div>
      <div>{item.originalFilename}</div>
    </div>
  );
}

export default function UploadsGallery({ uploads, onRefresh, onDelete }) {
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return uploads;
    return uploads.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.originalFilename.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
    );
  }, [uploads, search]);

  async function handleDelete(id) {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <div className="card">
        <div className="section-head wrap-head">
          <div>
            <h2>Your Files</h2>
            <p className="muted">View, download, or manage your uploaded items</p>
          </div>
          <div className="gallery-tools">
            {uploads.length > 0 && (
              <input
                type="search"
                className="input input-sm"
                placeholder="Search files..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search files"
              />
            )}
            <button className="btn btn-ghost btn-sm" onClick={onRefresh} type="button">
              Refresh
            </button>
          </div>
        </div>

        {!uploads.length ? (
          <div className="empty-box">
            No files uploaded yet. Upload an image, document, or text file above to get started.
          </div>
        ) : !filtered.length ? (
          <div className="empty-box">No files match &ldquo;{search}&rdquo;.</div>
        ) : (
          <div className="gallery-grid">
            {filtered.map((item) => (
              <article key={item.id} className="item-card">
                <div className="item-preview">
                  <ItemPreview item={item} onPreview={setPreviewItem} />
                </div>

                <div className="item-body">
                  <div className="item-top">
                    <h3 className="item-title">{item.title}</h3>
                    <StatusBadge status={item.status} />
                  </div>

                  {item.description && <p className="muted">{item.description}</p>}

                  <div className="item-meta">
                    <span>
                      {item.originalFilename} · {formatBytes(item.sizeBytes)}
                    </span>
                    <span>
                      {item.status === 'READY'
                        ? 'Ready to view & download'
                        : item.status === 'FAILED'
                          ? 'Could not process file'
                          : 'Preparing preview...'}
                    </span>
                  </div>

                  <div className="item-actions">
                    <button
                      className="btn btn-ghost btn-sm"
                      type="button"
                      onClick={() => setPreviewItem(item)}
                    >
                      Preview
                    </button>
                    <a
                      className="btn btn-ghost btn-sm"
                      href={`${item.contentUrl}?download=1`}
                    >
                      Download
                    </a>
                    <button
                      className="btn btn-danger btn-sm"
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                    >
                      {deletingId === item.id ? 'Removing...' : 'Delete'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {previewItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewItem(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h3 className="item-title">{previewItem.title}</h3>
                <p className="muted">
                  {previewItem.originalFilename} · {formatBytes(previewItem.sizeBytes)}
                </p>
              </div>
              <div className="modal-actions">
                <a
                  className="btn btn-ghost btn-sm"
                  href={previewItem.contentUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in tab
                </a>
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  onClick={() => setPreviewItem(null)}
                >
                  Close
                </button>
              </div>
            </div>

            <div className="modal-body">
              {previewItem.mimeType.startsWith('image/') ? (
                <img src={previewItem.contentUrl} alt={previewItem.title} />
              ) : previewItem.previewText ? (
                <pre>{previewItem.previewText}</pre>
              ) : previewItem.mimeType === 'application/pdf' ? (
                <iframe src={previewItem.contentUrl} title={previewItem.title} />
              ) : (
                <div className="empty-box">
                  Inline preview is unavailable for this file type. Use Download or Open in tab.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
