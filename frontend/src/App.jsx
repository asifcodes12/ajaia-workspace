import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import { api } from './api.js';
import Toolbar from './components/Toolbar.jsx';

const initials = (n) => (n || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const strip = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent.replace(/\s+/g, ' ').trim(); };
const preview = (html) => {
  const d = document.createElement('div'); d.innerHTML = html || '';
  const lines = [...d.querySelectorAll('h1,h2,h3,p,li')].map((el) => el.textContent.trim()).filter(Boolean);
  return (lines.length ? lines.join('\n') : strip(html)).slice(0, 320);
};
const fmtDate = (s) => {
  if (!s) return '';
  const d = new Date(s.replace(' ', 'T') + 'Z'); const mins = (Date.now() - d) / 60000;
  if (mins < 1) return 'just now';
  if (mins < 60) return `${Math.floor(mins)}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};
const svg = (paths, size = 18) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{paths}</svg>
);
const Icon = {
  doc: svg(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></>, 20),
  docs: svg(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></>),
  home: svg(<><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/></>),
  clock: svg(<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>),
  star: svg(<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1z"/>),
  users: svg(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>),
  search: svg(<><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></>, 17),
  plus: svg(<path d="M12 5v14M5 12h14"/>),
  upload: svg(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/></>),
  trash: svg(<><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></>, 16),
  share: svg(<><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></>, 16),
  back: svg(<path d="m15 18-6-6 6-6"/>, 17),
  logout: svg(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></>, 17),
  check: svg(<path d="M20 6 9 17l-5-5"/>, 16),
  alert: svg(<><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></>, 16),
  zap: svg(<path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/>),
  shield: svg(<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></>),
  calendar: svg(<><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></>, 20),
  briefcase: svg(<><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></>, 20),
  award: svg(<><circle cx="12" cy="8" r="6"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/></>, 20),
  filePlus: svg(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15h6"/></>, 20),
  bell: svg(<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></>, 19),
  settings: svg(<><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>),
  comment: svg(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>, 17),
  history: svg(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></>, 17),
  download: svg(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/></>, 16),
  copy: svg(<><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>, 16),
  grid: svg(<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></>, 17),
  list: svg(<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>, 17),
  moon: svg(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>, 17),
  sun: svg(<><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>, 17),
  dots: svg(<><circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/></>, 17),
  restore: svg(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></>, 16),
};
const Logo = () => <span className="logo-mark">{Icon.doc}</span>;

let toastFn = null;
const toast = (msg, err = false) => toastFn && toastFn(msg, err);
function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    toastFn = (msg, err) => {
      const id = Date.now() + Math.random();
      setItems((t) => [...t, { id, msg, err }]);
      setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 3400);
    };
  }, []);
  return <div className="toasts">{items.map((t) => (
    <div key={t.id} className={t.err ? 'toast err' : 'toast'}><span className="tic">{t.err ? Icon.alert : Icon.check}</span>{t.msg}</div>
  ))}</div>;
}

function ConfirmDialog({ title, body, confirmLabel, danger, onConfirm, onClose }) {
  return (
    <div className="overlay" onClick={onClose}><div className="dialog small" onClick={(e) => e.stopPropagation()}>
      <h2>{title}</h2><p className="sub">{body}</p>
      <div className="dialog-foot" style={{ gap: 10 }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className={danger ? 'btn danger' : 'btn primary'} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </div></div>
  );
}

/* ---------- Auth screens: login / signup / forgot / reset ---------- */
function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState(() => new URLSearchParams(location.search).get('reset') ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('asif@ajaia-docs.app');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(location.search).get('reset') || '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const finish = (r) => {
    localStorage.setItem('token', r.token); localStorage.setItem('user', JSON.stringify(r.user));
    onLogin(r.user);
  };
  const submit = async (e) => {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      if (mode === 'login') finish(await api('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) }));
      else if (mode === 'signup') finish(await api('/api/signup', { method: 'POST', body: JSON.stringify({ name, email, password }) }));
      else if (mode === 'forgot') {
        const r = await api('/api/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
        if (r.reset_token) { setResetToken(r.reset_token); setNotice(`${r.message} Your reset token is filled in below.`); setMode('reset'); }
        else setNotice(r.message);
      } else {
        await api('/api/reset-password', { method: 'POST', body: JSON.stringify({ token: resetToken, password }) });
        setNotice('Password updated. Sign in with your new password.'); setMode('login'); setPassword('');
      }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const titles = { login: ['Welcome back', 'Sign in to continue to your workspace.'],
    signup: ['Create your account', 'Start collaborating in under a minute.'],
    forgot: ['Forgot password', 'Enter your email and we will send a reset link.'],
    reset: ['Reset password', 'Choose a new password for your account.'] };
  return (
    <div className="login-page">
      <section className="login-brand">
        <div className="brand-row"><Logo /> Ajaia Workspace</div>
        <h1>Documents for your whole team.</h1>
        <p className="lede">Create, edit, share and manage documents with comments, version history and clear permissions.</p>
        <div className="feature-list">
          <div className="feature"><span className="fic">{Icon.zap}</span><div><b>Instant autosave</b><span>Every change is saved as you type, with version history.</span></div></div>
          <div className="feature"><span className="fic">{Icon.users}</span><div><b>Sharing with real permissions</b><span>Owner, editor and viewer access, enforced on the server.</span></div></div>
          <div className="feature"><span className="fic">{Icon.shield}</span><div><b>Import in one click</b><span>Turn .txt, .md and .docx files into editable documents.</span></div></div>
        </div>
      </section>
      <section className="login-form-side">
        <form className="login-card" onSubmit={submit}>
          <h2>{titles[mode][0]}</h2>
          <p className="sub">{titles[mode][1]}</p>
          {error && <div className="error">{error}</div>}
          {notice && <div className="notice">{notice}</div>}
          {mode === 'signup' && (
            <label className="field"><span>Full name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="Your name" /></label>)}
          {mode !== 'reset' && (
            <label className="field"><span>Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={mode !== 'signup'} /></label>)}
          {mode === 'reset' && (
            <label className="field"><span>Reset token</span>
              <input value={resetToken} onChange={(e) => setResetToken(e.target.value)} required /></label>)}
          {mode !== 'forgot' && (
            <label className="field"><span>{mode === 'reset' ? 'New password' : 'Password'}</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Enter your password" /></label>)}
          <button className="btn primary big" disabled={busy}>
            {busy ? 'Please wait…' : { login: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Update password' }[mode]}
          </button>
          <div className="auth-links">
            {mode === 'login' && <><button type="button" onClick={() => setMode('forgot')}>Forgot password?</button>
              <span>New here? <button type="button" onClick={() => setMode('signup')}>Create an account</button></span></>}
            {mode !== 'login' && <span>Already have an account? <button type="button" onClick={() => setMode('login')}>Sign in</button></span>}
          </div>
          <div className="login-note"><b>Reviewer accounts</b> — asif@ajaia-docs.app / asif1234 · sara@ajaia-docs.app / sara1234 · ahmed@ajaia-docs.app / ahmed1234</div>
        </form>
      </section>
    </div>
  );
}

/* ---------- Share dialog with member search ---------- */
function ShareDialog({ doc, user, onClose, onChanged }) {
  const [members, setMembers] = useState([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [role, setRole] = useState('viewer');
  const [error, setError] = useState('');
  useEffect(() => {
    const t = setTimeout(() => api(`/api/users?q=${encodeURIComponent(query)}`)
      .then((u) => setMembers(u.filter((m) => m.id !== user.id))).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [query]);
  const share = async () => {
    if (!selected) return setError('Choose a team member first.');
    setError('');
    try {
      onChanged(await api(`/api/documents/${doc.id}/share`, { method: 'POST', body: JSON.stringify({ email: selected.email, role }) }));
      toast(`Shared with ${selected.name} as ${role}`); setSelected(null); setQuery('');
    } catch (e) { setError(e.message); }
  };
  const changeRole = async (s, newRole) => {
    try {
      onChanged(await api(`/api/documents/${doc.id}/share`, { method: 'POST', body: JSON.stringify({ email: s.email, role: newRole }) }));
      toast(`${s.name} is now ${newRole}`);
    } catch (e) { setError(e.message); }
  };
  const revoke = async (s) => {
    try {
      onChanged(await api(`/api/documents/${doc.id}/share/${s.id}`, { method: 'DELETE' }));
      toast(`Access removed for ${s.name}`);
    } catch (e) { setError(e.message); }
  };
  const candidates = members.filter((m) => !doc.shares.some((s) => s.id === m.id));
  return (
    <div className="overlay" onClick={onClose}><div className="dialog" onClick={(e) => e.stopPropagation()}>
      <h2>Share “{doc.title}”</h2>
      <p className="sub">Search for a team member, choose their access level, and share. Viewers can read and comment; editors can also edit.</p>
      {error && <div className="error">{error}</div>}
      <div className="share-form">
        <input className="share-search" placeholder="Search team members by name or email…" value={query}
          onChange={(e) => { setQuery(e.target.value); setSelected(null); }} />
        <select className="role" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Access level">
          <option value="viewer">Viewer</option><option value="editor">Editor</option>
        </select>
        <button className="btn primary" onClick={share} disabled={!selected}>Share</button>
      </div>
      {query && !selected && (
        <div className="member-results">
          {candidates.length ? candidates.map((m) => (
            <button key={m.id} className="member-row" onClick={() => { setSelected(m); setQuery(`${m.name} · ${m.email}`); }}>
              <span className="avatar sm">{initials(m.name)}</span>
              <span className="who"><b>{m.name}</b><small>{m.email}</small></span>
            </button>
          )) : <p className="muted" style={{ padding: '8px 10px', margin: 0 }}>No matching team members.</p>}
        </div>
      )}
      <div className="share-list">
        <div className="share-row"><span className="avatar sm">{initials(doc.owner.name)}</span>
          <span className="who"><b>{doc.owner.name}</b><small>{doc.owner.email}</small></span>
          <span className="badge owner">Owner</span></div>
        {doc.shares.map((s) => (
          <div className="share-row" key={s.id}><span className="avatar sm">{initials(s.name)}</span>
            <span className="who"><b>{s.name}</b><small>{s.email}</small></span>
            <select className="role-select" value={s.role} aria-label={`Access for ${s.name}`}
              onChange={(e) => changeRole(s, e.target.value)}>
              <option value="viewer">Viewer</option><option value="editor">Editor</option>
            </select>
            <button className="remove-btn" onClick={() => revoke(s)}>Remove</button></div>
        ))}
        {!doc.shares.length && <p className="muted" style={{ padding: '6px 10px' }}>Not shared with anyone yet.</p>}
      </div>
      <div className="dialog-foot"><button className="btn primary" onClick={onClose}>Done</button></div>
    </div></div>
  );
}

/* ---------- Comments panel ---------- */
function CommentsPanel({ doc, user }) {
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyBody, setReplyBody] = useState('');
  const [loading, setLoading] = useState(true);
  const load = () => api(`/api/documents/${doc.id}/comments`).then((c) => { setComments(c); setLoading(false); }).catch(() => setLoading(false));
  useEffect(load, [doc.id]);
  const add = async (text, parentId) => {
    if (!text.trim()) return;
    try {
      await api(`/api/documents/${doc.id}/comments`, { method: 'POST', body: JSON.stringify({ body: text, parent_id: parentId }) });
      setBody(''); setReplyBody(''); setReplyTo(null); load();
    } catch (e) { toast(e.message, true); }
  };
  const resolve = async (c) => {
    try { await api(`/api/comments/${c.id}/resolve`, { method: 'PUT', body: JSON.stringify({ resolved: !c.resolved }) }); load(); }
    catch (e) { toast(e.message, true); }
  };
  const remove = async (c) => {
    try { await api(`/api/comments/${c.id}`, { method: 'DELETE' }); toast('Comment deleted'); load(); }
    catch (e) { toast(e.message, true); }
  };
  const renderComment = (c, isReply = false) => (
    <div key={c.id} className={`comment ${c.resolved ? 'resolved' : ''} ${isReply ? 'reply' : ''}`}>
      <div className="comment-head">
        <span className="avatar sm">{initials(c.author_name)}</span>
        <span className="who"><b>{c.author_name}</b><small>{fmtDate(c.created_at)}</small></span>
        {c.resolved ? <span className="badge viewer">Resolved</span> : null}
      </div>
      <p>{c.body}</p>
      <div className="comment-actions">
        {!isReply && <button onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}>Reply</button>}
        {!isReply && <button onClick={() => resolve(c)}>{c.resolved ? 'Reopen' : 'Resolve'}</button>}
        {c.author_id === user.id && <button className="danger-link" onClick={() => remove(c)}>Delete</button>}
      </div>
      {replyTo === c.id && (
        <div className="comment-form">
          <textarea value={replyBody} onChange={(e) => setReplyBody(e.target.value)} placeholder="Write a reply…" autoFocus rows={2} />
          <button className="btn primary" onClick={() => add(replyBody, c.id)}>Reply</button>
        </div>
      )}
      {(c.replies || []).map((r) => renderComment(r, true))}
    </div>
  );
  return (
    <div className="side-panel">
      <h3>Comments</h3>
      {loading ? <div className="skel" style={{ height: 120 }} /> : comments.length
        ? comments.map((c) => renderComment(c))
        : <p className="muted">No comments yet. Start the discussion below.</p>}
      <div className="comment-form">
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment…" rows={3} />
        <button className="btn primary" onClick={() => add(body, null)} disabled={!body.trim()}>Comment</button>
      </div>
    </div>
  );
}

/* ---------- Version history panel ---------- */
function VersionsPanel({ doc, readOnly, onRestored }) {
  const [versions, setVersions] = useState([]);
  const [previewId, setPreviewId] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = () => api(`/api/documents/${doc.id}/versions`).then((v) => { setVersions(v); setLoading(false); }).catch(() => setLoading(false));
  useEffect(load, [doc.id]);
  const restore = async (v) => {
    try {
      const restored = await api(`/api/documents/${doc.id}/versions/${v.id}/restore`, { method: 'POST' });
      toast('Version restored'); onRestored(restored); load();
    } catch (e) { toast(e.message, true); }
  };
  const snapshot = async () => {
    try { setVersions(await api(`/api/documents/${doc.id}/versions`, { method: 'POST' })); toast('Version saved'); }
    catch (e) { toast(e.message, true); }
  };
  return (
    <div className="side-panel">
      <h3>Version history</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>Snapshots are saved automatically on meaningful edits (at most once a minute).</p>
      {!readOnly && <button className="btn" onClick={snapshot} style={{ marginBottom: 14 }}>{Icon.history} Save version now</button>}
      {loading ? <div className="skel" style={{ height: 120 }} /> : versions.length ? versions.map((v) => (
        <div key={v.id} className="version-row">
          <div className="who"><b>{fmtDate(v.created_at)}</b>
            <small>{v.author_name || 'Unknown'} · {v.title}</small></div>
          <div className="comment-actions">
            <button onClick={() => setPreviewId(previewId === v.id ? null : v.id)}>{previewId === v.id ? 'Hide' : 'Preview'}</button>
            {!readOnly && <button onClick={() => restore(v)}>Restore</button>}
          </div>
          {previewId === v.id && <div className="version-preview">{preview(v.content) || 'Empty document'}</div>}
        </div>
      )) : <p className="muted">No saved versions yet. Edit the document and a snapshot will appear.</p>}
    </div>
  );
}

/* ---------- Editor ---------- */
function Editor({ doc, user, onBack }) {
  const [title, setTitle] = useState(doc.title);
  const [status, setStatus] = useState('All changes saved');
  const [lastSaved, setLastSaved] = useState(doc.updated_at);
  const [sharing, setSharing] = useState(false);
  const [panel, setPanel] = useState(null); // 'comments' | 'versions' | null
  const [exportOpen, setExportOpen] = useState(false);
  const [current, setCurrent] = useState(doc);
  const [presence, setPresence] = useState([]);
  const [remotePending, setRemotePending] = useState(null);
  const [counts, setCounts] = useState(() => {
    const text = strip(doc.content);
    return { words: text.split(/\s+/).filter(Boolean).length, chars: text.length };
  });
  const readOnly = doc.access === 'viewer';
  const timer = useRef(null);
  const titleRef = useRef(doc.title);
  const dirtyRef = useRef(false); // unsaved local edits exist
  const knownHashRef = useRef(doc.content_hash || null); // last server state we have seen
  const editSeqRef = useRef(0);
  const save = async (t, content) => {
    const seq = editSeqRef.current;
    setStatus('Saving…');
    try {
      const saved = await api(`/api/documents/${doc.id}`, { method: 'PUT', body: JSON.stringify({ title: t, content }) });
      knownHashRef.current = saved.content_hash || knownHashRef.current;
      if (editSeqRef.current === seq) dirtyRef.current = false;
      setRemotePending(null);
      setCurrent(saved); setLastSaved(saved.updated_at); setStatus('All changes saved');
    } catch (e) { setStatus('Save failed — retrying on next edit'); toast(e.message, true); }
  };
  const schedule = (content) => {
    if (readOnly) return;
    dirtyRef.current = true; editSeqRef.current += 1;
    setStatus('Unsaved changes');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(titleRef.current, content), 900);
  };
  const editor = useEditor({
    extensions: [StarterKit, Underline, Highlight, Link.configure({ openOnClick: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Image.configure({ inline: false, allowBase64: true }),
      Table.configure({ resizable: true }), TableRow, TableHeader, TableCell],
    content: doc.content || '<p></p>',
    editable: !readOnly,
    onUpdate: ({ editor }) => {
      const text = editor.getText();
      setCounts({ words: text.split(/\s+/).filter(Boolean).length, chars: text.length });
      schedule(editor.getHTML());
    },
  });
  // Presence heartbeat (polling; see ARCHITECTURE.md for the realtime tradeoff)
  useEffect(() => {
    const beat = () => api(`/api/documents/${doc.id}/presence`, { method: 'POST' }).then(setPresence).catch(() => {});
    beat();
    const t = setInterval(beat, 10000);
    return () => clearInterval(t);
  }, [doc.id]);
  // Near-real-time sync: poll the document version every 3s. If a
  // collaborator saved newer content and we have no unsaved local edits,
  // refresh in place; if we do, show a reload banner instead of
  // overwriting local work. Polling sync, not CRDT (see ARCHITECTURE.md).
  useEffect(() => {
    if (!editor) return undefined;
    const applyRemote = (fresh) => {
      clearTimeout(timer.current);
      dirtyRef.current = false;
      knownHashRef.current = fresh.content_hash || knownHashRef.current;
      setRemotePending(null);
      setCurrent(fresh); setTitle(fresh.title); titleRef.current = fresh.title;
      editor.commands.setContent(fresh.content || '<p></p>', false);
      const text = editor.getText();
      setCounts({ words: text.split(/\s+/).filter(Boolean).length, chars: text.length });
      setLastSaved(fresh.updated_at); setStatus('All changes saved');
    };
    const poll = async () => {
      try {
        const v = await api(`/api/documents/${doc.id}/version`);
        if (!v.content_hash || v.content_hash === knownHashRef.current) return;
        const fresh = await api(`/api/documents/${doc.id}`);
        if (fresh.content === editor.getHTML() && fresh.title === titleRef.current) {
          knownHashRef.current = fresh.content_hash; return;
        }
        if (dirtyRef.current) setRemotePending(fresh);
        else { applyRemote(fresh); toast('Updated by collaborator'); }
      } catch { /* offline/transient: next poll retries */ }
    };
    const t = setInterval(poll, 3000);
    return () => clearInterval(t);
  }, [editor, doc.id]);
  const reloadRemote = () => {
    if (!remotePending || !editor) return;
    clearTimeout(timer.current);
    dirtyRef.current = false;
    knownHashRef.current = remotePending.content_hash || knownHashRef.current;
    setCurrent(remotePending); setTitle(remotePending.title); titleRef.current = remotePending.title;
    editor.commands.setContent(remotePending.content || '<p></p>', false);
    const text = editor.getText();
    setCounts({ words: text.split(/\s+/).filter(Boolean).length, chars: text.length });
    setLastSaved(remotePending.updated_at); setStatus('All changes saved');
    setRemotePending(null);
    toast('Reloaded latest version');
  };
  const manualSave = () => { clearTimeout(timer.current); save(titleRef.current, editor?.getHTML()); toast('Saved'); };
  const exportDoc = async (format) => {
    setExportOpen(false);
    if (format === 'pdf') { window.print(); return; }
    if (format === 'copy') {
      await navigator.clipboard.writeText(strip(editor?.getHTML() || doc.content));
      toast('Content copied to clipboard'); return;
    }
    try {
      const res = await fetch(`/api/documents/${doc.id}/export?format=${format}`,
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${title.replace(/[^\w\- ]+/g, '').trim() || 'document'}.${format}`;
      a.click(); URL.revokeObjectURL(a.href);
      toast(`Exported as .${format}`);
    } catch (e) { toast(e.message, true); }
  };
  const onRestored = (restored) => {
    setCurrent(restored); setTitle(restored.title); titleRef.current = restored.title;
    editor?.commands.setContent(restored.content || '<p></p>', false);
    dirtyRef.current = false; knownHashRef.current = restored.content_hash || knownHashRef.current;
    setStatus('All changes saved'); setLastSaved(restored.updated_at);
  };
  return (
    <div className="editor-page">
      <header className="editor-head">
        <button className="back-btn" onClick={onBack}>{Icon.back} Documents</button><span className="crumb-sep">/</span>
        <div>
          <input className="title-input" value={title} disabled={readOnly} aria-label="Document title"
            onChange={(e) => { setTitle(e.target.value); titleRef.current = e.target.value; schedule(editor?.getHTML()); }} />
          <div className={status === 'All changes saved' ? 'save-status' : 'save-status saving'}>
            <span className="sdot" />
            {readOnly ? 'View only — shared with you' : `${status}${lastSaved ? ` · Last saved ${fmtDate(lastSaved)}` : ''}`}
          </div>
        </div>
        <span className="spacer" />
        <div className="presence" title="People viewing this document now">
          {presence.map((p) => <span key={p.id} className="avatar sm presence-avatar" title={`${p.name} is viewing now`}>{initials(p.name)}</span>)}
        </div>
        {!readOnly && <button className="btn" onClick={manualSave}>{Icon.check} Save</button>}
        <button className={`btn ${panel === 'comments' ? 'primary' : ''}`} onClick={() => setPanel(panel === 'comments' ? null : 'comments')}>
          {Icon.comment} Comments{current.comment_count ? ` (${current.comment_count})` : ''}</button>
        <button className={`btn ${panel === 'versions' ? 'primary' : ''}`} onClick={() => setPanel(panel === 'versions' ? null : 'versions')}>
          {Icon.history} History</button>
        <div className="menu-wrap">
          <button className="btn" onClick={() => setExportOpen(!exportOpen)}>{Icon.download} Export</button>
          {exportOpen && (
            <div className="menu">
              <button onClick={() => exportDoc('md')}>Markdown (.md)</button>
              <button onClick={() => exportDoc('txt')}>Plain text (.txt)</button>
              <button onClick={() => exportDoc('pdf')}>PDF (print view)</button>
              <button onClick={() => exportDoc('copy')}>Copy content</button>
            </div>
          )}
        </div>
        {doc.access === 'owner' && <button className="btn primary" onClick={() => setSharing(true)}>{Icon.share} Share</button>}
        <span className="avatar" title={`${user.name} (${user.email})`}>{initials(user.name)}</span>
      </header>
      <Toolbar editor={editor} disabled={readOnly} words={counts.words} chars={counts.chars} onError={(m) => toast(m, true)} />
      {remotePending && (
        <div className="sync-banner" role="alert">
          <span>A collaborator saved a newer version of this document. Your unsaved changes are still here.</span>
          <button className="btn small primary" onClick={reloadRemote}>Reload latest version</button>
          <button className="btn small" onClick={() => setRemotePending(null)}>Keep mine</button>
        </div>
      )}
      <div className="editor-body">
        <main className="paper-wrap"><div className="paper"><EditorContent editor={editor} /></div></main>
        {panel === 'comments' && <CommentsPanel doc={current} user={user} />}
        {panel === 'versions' && <VersionsPanel doc={current} readOnly={readOnly} onRestored={onRestored} />}
      </div>
      {sharing && <ShareDialog doc={current} user={user} onClose={() => setSharing(false)} onChanged={setCurrent} />}
    </div>
  );
}

const TEMPLATES = [
  { key: 'blank', name: 'Blank document', desc: 'Start from scratch', icon: 'filePlus',
    title: 'Untitled document', content: '<p></p>' },
  { key: 'meeting', name: 'Meeting notes', desc: 'Agenda, decisions, actions', icon: 'calendar',
    title: 'Meeting notes',
    content: '<h1>Meeting notes</h1><p><strong>Date:</strong> </p><p><strong>Attendees:</strong> </p><h2>Agenda</h2><ul><li>Topic one</li><li>Topic two</li></ul><h2>Decisions</h2><ul><li></li></ul><h2>Action items</h2><ol><li>Owner — task — due date</li></ol>' },
  { key: 'brief', name: 'Project brief', desc: 'Goals, scope, timeline', icon: 'briefcase',
    title: 'Project brief',
    content: '<h1>Project brief</h1><h2>Goal</h2><p>What outcome are we driving?</p><h2>Scope</h2><ul><li>In scope</li><li>Out of scope</li></ul><h2>Timeline</h2><ol><li>Milestone one</li><li>Milestone two</li></ol><h2>Risks</h2><p></p>' },
  { key: 'resume', name: 'Resume draft', desc: 'Experience and skills', icon: 'award',
    title: 'Resume draft',
    content: '<h1>Your Name</h1><p>Role · City · Email</p><h2>Summary</h2><p>Two lines on your strongest work.</p><h2>Experience</h2><p><strong>Job title — Company</strong></p><ul><li>Key achievement with a measurable result</li></ul><h2>Skills</h2><p></p>' },
];

const NAV = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'owned', label: 'My Documents', icon: 'docs' },
  { key: 'shared', label: 'Shared With Me', icon: 'users' },
  { key: 'recent', label: 'Recent', icon: 'clock' },
  { key: 'starred', label: 'Starred', icon: 'star' },
  { key: 'trash', label: 'Trash', icon: 'trash' },
  { key: 'team', label: 'Team Members', icon: 'users' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

function Dashboard({ user, setUser, onLogout, onOpen }) {
  const [view, setView] = useState('home');
  const [docs, setDocs] = useState([]);
  const [allDocs, setAllDocs] = useState([]);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('modified');
  const [layout, setLayout] = useState(() => localStorage.getItem('layout') || 'list');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [activity, setActivity] = useState([]);
  const [team, setTeam] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [menuFor, setMenuFor] = useState(null);
  const fileRef = useRef(null);
  const isDocView = ['home', 'owned', 'shared', 'recent', 'starred', 'trash'].includes(view);
  const filter = view === 'home' ? 'all' : view;

  const load = () => {
    setLoading(true);
    api(`/api/documents?q=${encodeURIComponent(q)}&filter=${filter}&sort=${sort}`)
      .then((d) => { setDocs(d); setLoading(false); })
      .catch((e) => { setError(e.message); setLoading(false); });
    api('/api/documents').then(setAllDocs).catch(() => {});
    api('/api/notifications').then(setNotifications).catch(() => {});
    api('/api/activity').then(setActivity).catch(() => {});
  };
  useEffect(() => { const t = setTimeout(load, 220); return () => clearTimeout(t); }, [q, view, sort]);
  useEffect(() => { if (view === 'team') api('/api/users').then(setTeam).catch(() => {}); }, [view]);

  const create = async (tpl) => {
    try {
      const d = await api('/api/documents', { method: 'POST', body: JSON.stringify({ title: tpl.title, content: tpl.content }) });
      toast('Document created'); onOpen(d);
    } catch (e) { toast(e.message, true); }
  };
  const upload = async (file) => {
    setError('');
    if (!/\.(txt|md|docx)$/i.test(file.name)) return setError('Only .txt, .md and .docx files are supported.');
    const max = /\.docx$/i.test(file.name) ? 2 * 1024 * 1024 : 1024 * 1024;
    if (file.size > max) return setError(`File is too large (max ${max / 1024 / 1024} MB).`);
    try {
      let payload;
      if (/\.docx$/i.test(file.name)) {
        const buf = new Uint8Array(await file.arrayBuffer());
        let binary = ''; buf.forEach((b) => { binary += String.fromCharCode(b); });
        payload = { filename: file.name, base64: btoa(binary) };
      } else payload = { filename: file.name, text: await file.text() };
      const d = await api('/api/upload', { method: 'POST', body: JSON.stringify(payload) });
      toast(`Imported “${file.name}”`); onOpen(d);
    } catch (e) { setError(e.message); }
  };
  const act = async (fn, msg) => { try { await fn(); toast(msg); load(); } catch (e) { toast(e.message, true); } };
  const unread = notifications.filter((n) => !n.is_read).length;
  const counts = {
    owned: allDocs.filter((d) => d.access === 'owner').length,
    shared: allDocs.filter((d) => d.access !== 'owner').length,
    starred: allDocs.filter((d) => d.starred).length,
  };
  const kb = Math.max(1, Math.round(allDocs.reduce((n, d) => n + (d.content || '').length, 0) / 1024));
  const firstName = user.name.split(' ')[0];
  const viewTitle = NAV.find((n) => n.key === view)?.label || 'Home';

  const trashConfirm = (d) => setConfirm({
    title: 'Move to trash?', body: `“${d.title}” will move to Trash. You can restore it later.`,
    confirmLabel: 'Move to trash', danger: true,
    onConfirm: () => { setConfirm(null); act(() => api(`/api/documents/${d.id}`, { method: 'DELETE' }), 'Moved to trash'); },
  });
  const deleteConfirm = (d) => setConfirm({
    title: 'Delete permanently?', body: `“${d.title}” will be deleted forever. This cannot be undone.`,
    confirmLabel: 'Delete forever', danger: true,
    onConfirm: () => { setConfirm(null); act(() => api(`/api/documents/${d.id}/permanent`, { method: 'DELETE' }), 'Document deleted permanently'); },
  });
  const moreMenu = (d) => (
    <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
      <button className="icon-btn" title="More actions" aria-label="More actions"
        onClick={() => setMenuFor(menuFor === d.id ? null : d.id)}>{Icon.dots}</button>
      {menuFor === d.id && (
        <div className="menu row-menu">
          {view === 'trash' ? <>
            <button onClick={() => { setMenuFor(null); act(() => api(`/api/documents/${d.id}/restore`, { method: 'POST' }), 'Document restored'); }}>Restore</button>
            <button className="menu-danger" onClick={() => { setMenuFor(null); deleteConfirm(d); }}>Delete permanently</button>
          </> : <>
            <button onClick={() => { setMenuFor(null); onOpen(d); }}>Open</button>
            <button onClick={() => { setMenuFor(null); act(() => api(`/api/documents/${d.id}/duplicate`, { method: 'POST' }), 'Document duplicated'); }}>Duplicate</button>
            <button onClick={() => { setMenuFor(null); act(() => api(`/api/documents/${d.id}/star`, { method: 'POST' }), d.starred ? 'Removed from Starred' : 'Added to Starred'); }}>{d.starred ? 'Remove star' : 'Star'}</button>
            {d.access === 'owner' && <button className="menu-danger" onClick={() => { setMenuFor(null); trashConfirm(d); }}>Move to trash</button>}
          </>}
        </div>
      )}
    </div>
  );
  const sharingLabel = (d) => d.access === 'owner'
    ? (d.shares?.length ? `Shared · ${d.shares.length}` : 'Private')
    : d.access === 'editor' ? 'Shared · can edit' : 'Shared · can view';
  const docRow = (d) => (
    <div className="doc-trow" key={d.id} onClick={() => view !== 'trash' && onOpen(d)}>
      <span className="doc-ic">{Icon.docs}</span>
      <span className="doc-name"><b>{d.title}</b>
        {d.comment_count > 0 && <small>{d.comment_count} open comments</small>}</span>
      <span className="doc-owner">{d.access === 'owner' ? 'You' : d.owner.name}</span>
      <span className="doc-modified">{fmtDate(d.updated_at)}</span>
      <span className="doc-sharing"><span className={`badge ${d.access}`}>{sharingLabel(d)}</span></span>
      <button className={`icon-btn ${d.starred ? 'starred' : ''}`} title={d.starred ? 'Unstar' : 'Star'}
        onClick={(e) => { e.stopPropagation(); act(() => api(`/api/documents/${d.id}/star`, { method: 'POST' }), d.starred ? 'Removed from Starred' : 'Added to Starred'); }}>{Icon.star}</button>
      {moreMenu(d)}
    </div>
  );
  const docCard = (d) => (
    <article className="doc-card" key={d.id} onClick={() => view !== 'trash' && onOpen(d)}>
      <div className="doc-preview">{preview(d.content) || <span className="ph">Empty document</span>}</div>
      <div className="doc-meta">
        <h3>{d.title}</h3>
        <div className="doc-sub">
          <span>{d.access === 'owner' ? 'You' : d.owner.name}</span>
          <span className="dot" /><span>{fmtDate(d.updated_at)}</span>
          <span className="dot" /><span>{sharingLabel(d)}</span>
        </div>
        <div className="card-foot">
          <button className={`icon-btn ${d.starred ? 'starred' : ''}`} title={d.starred ? 'Unstar' : 'Star'}
            onClick={(e) => { e.stopPropagation(); act(() => api(`/api/documents/${d.id}/star`, { method: 'POST' }), d.starred ? 'Removed from Starred' : 'Added to Starred'); }}>{Icon.star}</button>
          {moreMenu(d)}
        </div>
      </div>
    </article>
  );

  return (
    <div className="shell" onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]); }}>
      {dragOver && <div className="drop-overlay">Drop a .txt, .md or .docx file to import it</div>}
      <aside className="sidebar">
        <div className="brand-row"><Logo /> Ajaia Workspace</div>
        <button className="btn primary" style={{ justifyContent: 'center', margin: '0 4px 8px' }} onClick={() => create(TEMPLATES[0])}>{Icon.plus} Create document</button>
        <div className="nav-label">Workspace</div>
        {NAV.map((n) => (
          <button key={n.key} className={view === n.key ? 'nav-item active' : 'nav-item'} onClick={() => setView(n.key)}>
            {Icon[n.icon]} {n.label}
            {counts[n.key] !== undefined && <span className="count">{counts[n.key]}</span>}
          </button>
        ))}
        <div className="spacer" />
        <div className="usage">
          <b>Your documents</b>
          <span>{allDocs.length} {allDocs.length === 1 ? 'document' : 'documents'} · {kb} KB </span>
        </div>
        <div className="user-chip">
          <span className="avatar sm">{initials(user.name)}</span>
          <span className="who"><b>{user.name}</b><span>{user.email}</span></span>
          <button className="signout" title="Sign out" onClick={onLogout}>{Icon.logout}</button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <nav className="breadcrumb"><span>Ajaia Workspace</span><span className="crumb-sep">/</span><b>{viewTitle}</b></nav>
          <div className="searchbox">{Icon.search}
            <input placeholder="Search title, content or owner…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search documents" /></div>
          <span className="spacer" style={{ flex: 1 }} />
          <input ref={fileRef} type="file" accept=".txt,.md,.docx" hidden
            onChange={(e) => { if (e.target.files[0]) upload(e.target.files[0]); e.target.value = ''; }} />
          <button className="btn" title="Import a .txt, .md or .docx file (max 2 MB) as a new document"
            onClick={() => fileRef.current.click()}>{Icon.upload} Import file</button>
          <div className="menu-wrap">
            <button className="icon-btn bell" title="Notifications" onClick={() => { setNotifOpen(!notifOpen); setAvatarOpen(false); }}>
              {Icon.bell}{unread > 0 && <span className="bell-badge">{unread}</span>}
            </button>
            {notifOpen && (
              <div className="menu notif-menu">
                <div className="menu-head"><b>Notifications</b>
                  {unread > 0 && <button onClick={() => act(() => api('/api/notifications/read-all', { method: 'POST' }), 'All marked as read')}>Mark all read</button>}
                </div>
                {notifications.length ? notifications.slice(0, 12).map((n) => (
                  <button key={n.id} className={n.is_read ? 'notif' : 'notif unread'}
                    onClick={async () => { await api(`/api/notifications/${n.id}/read`, { method: 'PUT' }); setNotifOpen(false); load(); }}>
                    <span>{n.message}</span><small>{fmtDate(n.created_at)}</small>
                  </button>
                )) : <p className="muted" style={{ padding: '10px 14px', margin: 0 }}>No notifications yet.</p>}
              </div>
            )}
          </div>
          <div className="menu-wrap">
            <button className="avatar avatar-btn" title={`${user.name} (${user.email})`}
              onClick={() => { setAvatarOpen(!avatarOpen); setNotifOpen(false); }}>{initials(user.name)}</button>
            {avatarOpen && (
              <div className="menu">
                <div className="menu-head"><b>{user.name}</b><small>{user.email}</small></div>
                <button onClick={() => { setView('settings'); setAvatarOpen(false); }}>Profile & settings</button>
                <button onClick={onLogout}>Sign out</button>
              </div>
            )}
          </div>
        </header>
        <main className="content">
          {view === 'team' && <TeamView team={team} user={user} />}
          {view === 'settings' && <SettingsView user={user} setUser={setUser} />}
          {isDocView && <>
            {view === 'home' && <>
              <div className="page-head">
                <div><h1>Home</h1><p>Welcome back, {firstName}. Recent documents, shared files and activity in one place.</p></div>
                <div className="row">
                  <button className="btn" title="Import a .txt, .md or .docx file (max 2 MB)" onClick={() => fileRef.current.click()}>{Icon.upload} Import file</button>
                  <button className="btn primary" onClick={() => create(TEMPLATES[0])}>{Icon.plus} Create document</button>
                </div>
              </div>
              <div className="section-head"><h2>Templates</h2></div>
              <div className="templates">
                {TEMPLATES.map((t, i) => (
                  <button key={t.key} className="template" style={{ animationDelay: `${i * 60}ms` }} onClick={() => create(t)}>
                    <span className="tic">{Icon[t.icon]}</span>
                    <b>{t.name}</b><span>{t.desc}</span>
                  </button>
                ))}
              </div>
              {activity.length > 0 && <>
                <div className="section-head"><h2>Recent activity</h2></div>
                <div className="activity-list">
                  {activity.slice(0, 5).map((a) => (
                    <div key={a.id} className="activity-row">
                      <span className="avatar sm">{initials(a.actor_name || '?')}</span>
                      <span><b>{a.actor_name}</b> {a.action}{a.document_title ? <> · “{a.document_title}”</> : ''}</span>
                      <small>{fmtDate(a.created_at)}</small>
                    </div>
                  ))}
                </div>
              </>}
            </>}
            <div className="section-head">
              <h2>{view === 'home' ? 'All documents' : viewTitle}</h2>
              <span className="list-controls">
                <span>{docs.length} {docs.length === 1 ? 'document' : 'documents'}{q && ` matching “${q}”`}</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort documents">
                  <option value="modified">Last modified</option>
                  <option value="name">Name</option>
                  <option value="owner">Owner</option>
                </select>
                <button className={`icon-btn ${layout === 'grid' ? 'active-toggle' : ''}`} title="Grid view"
                  onClick={() => { setLayout('grid'); localStorage.setItem('layout', 'grid'); }}>{Icon.grid}</button>
                <button className={`icon-btn ${layout === 'list' ? 'active-toggle' : ''}`} title="List view"
                  onClick={() => { setLayout('list'); localStorage.setItem('layout', 'list'); }}>{Icon.list}</button>
              </span>
            </div>
            {error && <div className="error">{error}</div>}
            {loading ? (
              <div className="doc-table">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skel" />)}</div>
            ) : !docs.length ? (
              <div className="empty">
                <div className="eic">{Icon[NAV.find((n) => n.key === view)?.icon || 'docs']}</div>
                <h3>{q ? 'No matches found' : {
                  home: 'No documents yet', owned: 'No documents yet', shared: 'Nothing shared with you yet',
                  recent: 'Nothing opened recently', starred: 'No starred documents', trash: 'Trash is empty',
                }[view]}</h3>
                <p>{q ? 'Try a different search term.' : {
                  home: 'Create your first document or import a file to get started.',
                  owned: 'Create your first document or import a file to get started.',
                  shared: 'When a teammate shares a document with you, it will appear here.',
                  recent: 'Documents you open will appear here for quick access.',
                  starred: 'Star important documents to find them quickly.',
                  trash: 'Deleted documents stay here until you remove them permanently.',
                }[view]}</p>
                {(view === 'home' || view === 'owned') && !q &&
                  <button className="btn primary" onClick={() => create(TEMPLATES[0])}>{Icon.plus} Create a document</button>}
              </div>
            ) : (
              layout === 'grid' ? <div className="grid">{docs.map(docCard)}</div> : (
                <div className="doc-table">
                  <div className="doc-thead"><span /><span>Name</span><span>Owner</span><span>Last modified</span><span>Sharing</span><span /><span /></div>
                  {docs.map(docRow)}
                </div>
              )
            )}
          </>}
        </main>
      </div>
      {confirm && <ConfirmDialog {...confirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}

function TeamView({ team, user }) {
  return (
    <>
      <div className="section-head"><h2>Team Members</h2><span>{team.length} people in this workspace</span></div>
      <div className="team-list">
        {team.map((m) => (
          <div key={m.id} className="team-row">
            <span className="avatar">{initials(m.name)}</span>
            <span className="who"><b>{m.name}{m.id === user.id ? ' (you)' : ''}</b><small>{m.email}</small></span>
            <span className="badge owner">{m.id === user.id ? 'You' : 'Member'}</span>
          </div>
        ))}
      </div>
      <p className="muted">Share any document with a team member from the Share button inside the editor.</p>
    </>
  );
}

function SettingsView({ user, setUser }) {
  const [name, setName] = useState(user.name);
  const [theme, setTheme] = useState(user.theme || 'light');
  const [notifyShares, setNotifyShares] = useState(user.notify_shares !== false);
  const [notifyComments, setNotifyComments] = useState(user.notify_comments !== false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const saveProfile = async () => {
    try {
      const u = await api('/api/profile', { method: 'PUT', body: JSON.stringify({ name }) });
      setUser(u); localStorage.setItem('user', JSON.stringify(u)); toast('Profile updated');
    } catch (e) { toast(e.message, true); }
  };
  const saveSettings = async (next) => {
    const payload = { theme, notify_shares: notifyShares, notify_comments: notifyComments, ...next };
    try {
      const u = await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
      setUser(u); localStorage.setItem('user', JSON.stringify(u));
      document.documentElement.dataset.theme = u.theme;
      localStorage.setItem('theme', u.theme);
      toast('Settings saved');
    } catch (e) { toast(e.message, true); }
  };
  const changePassword = async () => {
    try {
      await api('/api/change-password', { method: 'POST', body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }) });
      setCurrentPassword(''); setNewPassword(''); toast('Password changed');
    } catch (e) { toast(e.message, true); }
  };
  return (
    <div className="settings">
      <div className="section-head"><h2>Settings</h2><span>Profile, appearance and notifications</span></div>
      <section className="settings-card">
        <h3>Profile</h3>
        <label className="field"><span>Full name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Email</span>
          <input value={user.email} disabled /></label>
        <button className="btn primary" onClick={saveProfile}>Save profile</button>
      </section>
      <section className="settings-card">
        <h3>Appearance</h3>
        <div className="row" style={{ display: 'flex', gap: 10 }}>
          <button className={`btn ${theme === 'light' ? 'primary' : ''}`}
            onClick={() => { setTheme('light'); saveSettings({ theme: 'light' }); }}>{Icon.sun} Light</button>
          <button className={`btn ${theme === 'dark' ? 'primary' : ''}`}
            onClick={() => { setTheme('dark'); saveSettings({ theme: 'dark' }); }}>{Icon.moon} Dark</button>
        </div>
      </section>
      <section className="settings-card">
        <h3>Notifications</h3>
        <label className="check-row"><input type="checkbox" checked={notifyShares}
          onChange={(e) => { setNotifyShares(e.target.checked); saveSettings({ notify_shares: e.target.checked }); }} />
          Notify me when a document is shared with me</label>
        <label className="check-row"><input type="checkbox" checked={notifyComments}
          onChange={(e) => { setNotifyComments(e.target.checked); saveSettings({ notify_comments: e.target.checked }); }} />
          Notify me about comments and replies</label>
      </section>
      <section className="settings-card">
        <h3>Change password</h3>
        <label className="field"><span>Current password</span>
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label>
        <label className="field"><span>New password</span>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label>
        <button className="btn primary" onClick={changePassword} disabled={!currentPassword || newPassword.length < 6}>Change password</button>
      </section>
      <section className="settings-card">
        <h3>Workspace</h3>
        <p className="muted" style={{ margin: 0 }}>Ajaia Workspace · Documents, sharing, comments and version history for your team.</p>
      </section>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [openDoc, setOpenDoc] = useState(null);
  useEffect(() => {
    const theme = user?.theme || localStorage.getItem('theme') || 'light';
    document.documentElement.dataset.theme = theme;
  }, [user]);
  const open = async (d) => {
    try { setOpenDoc(await api(`/api/documents/${d.id}`)); }
    catch (e) { toast(e.message, true); }
  };
  return (
    <>
      {!user ? <AuthScreen onLogin={setUser} />
        : openDoc ? <Editor doc={openDoc} user={user} onBack={() => setOpenDoc(null)} />
        : <Dashboard user={user} setUser={setUser} onOpen={open}
            onLogout={() => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); toast('Signed out'); }} />}
      <Toasts />
    </>
  );
}
