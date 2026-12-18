export function ErrorNote({ error }) {
  if (!error) return null;
  return <p className="note error" role="alert">{error.message || String(error)}</p>;
}

export function OkNote({ children }) {
  if (!children) return null;
  return <p className="note ok" role="status">{children}</p>;
}

export function Pager({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <button className="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="muted">Page {page} of {pages}</span>
      <button className="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </div>
  );
}
