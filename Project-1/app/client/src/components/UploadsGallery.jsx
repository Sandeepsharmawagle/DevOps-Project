import { formatBytes } from '../api';

function StatusBadge({ status }) {
  const cls =
    status === 'READY'
      ? 'badge-ready'
      : status === 'FAILED'
        ? 'badge-failed'
        : 'badge-processing';
  return <span className={`badge ${cls}`}>{status}</span>;
}

function ItemPreview({ item }) {
  if (item.mimeType.startsWith('image/')) {
    return <img src={item.contentUrl} alt={item.title} loading="lazy" />;
  }
  if (item.previewText) {
    return <pre>{item.previewText}</pre>;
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
  return (
    <div className="card">
      <div className="section-head">
        <div>
          <h2>Rendered S3 Data</h2>
          <p className="muted">Objects streamed from S3 after SQS verification</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onRefresh} type="button">
          Refresh
        </button>
      </div>

      {!uploads.length ? (
        <div className="empty-box">
          No uploads yet. Upload an image or text/JSON file above to see it rendered back here from S3.
        </div>
      ) : (
        <div className="gallery-grid">
          {uploads.map((item) => (
            <article key={item.id} className="item-card">
              <div className="item-preview">
                <ItemPreview item={item} />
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
                    {item.checksum
                      ? `SHA-256: ${item.checksum.slice(0, 14)}...`
                      : 'Processing via SQS worker...'}
                  </span>
                </div>

                <div className="item-actions">
                  <a
                    className="btn btn-ghost btn-sm"
                    href={item.contentUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open
                  </a>
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`${item.contentUrl}?download=1`}
                  >
                    Download
                  </a>
                  <button
                    className="btn btn-danger btn-sm"
                    type="button"
                    onClick={() => onDelete(item.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
