import { Fragment, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { ErrorNote, Pager } from '../components/Feedback.jsx';

export default function Audit() {
  const [params, setParams] = useSearchParams();
  const flag = params.get('flag') || '';
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const q = new URLSearchParams({ page, limit: 15 });
    if (flag) q.set('entityKey', flag);
    api.get(`/audit?${q}`).then(setData).catch(setError);
  }, [page, flag]);

  return (
    <>
      <header className="page-head"><h1>Audit log</h1></header>
      <div className="toolbar">
        <input placeholder="Filter by flag key" value={flag} aria-label="Filter by flag key"
          onChange={(e) => { setPage(1); setParams(e.target.value ? { flag: e.target.value } : {}); }} />
      </div>
      <ErrorNote error={error} />
      {data && data.data.length === 0 && <div className="empty"><p>No changes recorded{flag ? ` for "${flag}"` : ''}.</p></div>}
      {data && data.data.length > 0 && (
        <table className="table">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Target</th><th /></tr></thead>
          <tbody>
            {data.data.map((e) => (
              <Fragment key={e._id}>
                <tr>
                  <td>{new Date(e.createdAt).toLocaleString()}</td>
                  <td>{e.actor}</td>
                  <td>{e.action}</td>
                  <td><code>{e.entityKey}</code></td>
                  <td>{(e.before || e.after) && <button className="ghost" onClick={() => setOpen(open === e._id ? null : e._id)}>{open === e._id ? 'Hide' : 'Details'}</button>}</td>
                </tr>
                {open === e._id && (
                  <tr className="detail">
                    <td colSpan={5}>
                      <div className="diff">
                        <div><b>Before</b><pre>{JSON.stringify(e.before, null, 2)}</pre></div>
                        <div><b>After</b><pre>{JSON.stringify(e.after, null, 2)}</pre></div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}
