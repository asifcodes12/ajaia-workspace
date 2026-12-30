import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import mammoth from 'mammoth';
import { createDb, hashPassword, verifyPassword } from './db/database.js';
import { signToken, requireAuth } from './middleware/auth.js';
import { createDocumentService } from './services/documents.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function textToHtml(text, isMd) {
  return text.split(/\r?\n/).map((line) => {
    const t = line.trim();
    if (!t) return '';
    if (isMd && t.startsWith('### ')) return `<h3>${escapeHtml(t.slice(4))}</h3>`;
    if (isMd && t.startsWith('## ')) return `<h2>${escapeHtml(t.slice(3))}</h2>`;
    if (isMd && t.startsWith('# ')) return `<h1>${escapeHtml(t.slice(2))}</h1>`;
    if (isMd && /^[-*] /.test(t)) return `<ul><li>${escapeHtml(t.slice(2))}</li></ul>`;
    if (isMd && t.startsWith('> ')) return `<blockquote>${escapeHtml(t.slice(2))}</blockquote>`;
    let html = escapeHtml(t);
    if (isMd) html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
    return `<p>${html}</p>`;
  }).join('');
}
// Strip scripts/event handlers from imported DOCX HTML before storage.
export const sanitizeHtml = (html) => String(html || '')
  .replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<style[\s\S]*?<\/style>/gi, '')
  .replace(/\son\w+="[^"]*"/gi, '')
  .replace(/href="javascript:[^"]*"/gi, 'href="#"');
export function htmlToMarkdown(html) {
  const cellText = (c) => c.replace(/<[^>]+>/g, '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
  const withTables = String(html || '').replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, inner) => {
    const rows = [...inner.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) =>
      [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => cellText(c[1])));
    if (!rows.length) return '';
    const width = Math.max(...rows.map((r) => r.length));
    const line = (r) => `| ${Array.from({ length: width }, (_, i) => r[i] || '').join(' | ')} |`;
    return `\n\n${line(rows[0])}\n| ${Array(width).fill('---').join(' | ')} |\n${rows.slice(1).map(line).join('\n')}\n\n`;
  });
  const withImages = withTables.replace(/<img[^>]*>/gi, (tag) => {
    const src = (tag.match(/src="([^"]*)"/i) || [])[1] || '';
    const alt = (tag.match(/alt="([^"]*)"/i) || [])[1] || 'image';
    // Embedded (base64) images are noted, not dumped into the .md file.
    return src.startsWith('data:') ? `\n\n*[Embedded image: ${alt} — see original document]*\n\n` : `\n\n![${alt}](${src})\n\n`;
  });
  return withImages
    .replace(/<h1[^>]*>(.*?)<\/h1>/gis, '# $1\n\n')
    .replace(/<h2[^>]*>(.*?)<\/h2>/gis, '## $1\n\n')
    .replace(/<h3[^>]*>(.*?)<\/h3>/gis, '### $1\n\n')
    .replace(/<strong[^>]*>(.*?)<\/strong>/gis, '**$1**')
    .replace(/<b[^>]*>(.*?)<\/b>/gis, '**$1**')
    .replace(/<em[^>]*>(.*?)<\/em>/gis, '*$1*')
    .replace(/<i[^>]*>(.*?)<\/i>/gis, '*$1*')
    .replace(/<s[^>]*>(.*?)<\/s>/gis, '~~$1~~')
    .replace(/<blockquote[^>]*>(.*?)<\/blockquote>/gis, '> $1\n\n')
    .replace(/<li[^>]*>(.*?)<\/li>/gis, '- $1\n')
    .replace(/<hr[^>]*>/gi, '\n---\n\n')
    .replace(/<br[^>]*>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, theme: u.theme || 'light',
  notify_shares: u.notify_shares !== 0, notify_comments: u.notify_comments !== 0, created_at: u.created_at });

export function createApp(db = createDb()) {
  const app = express();
  const docs = createDocumentService(db);
  app.use(express.json({ limit: '5mb' }));
  const auth = requireAuth(db);
  const send = (res, r) => r.error ? res.status(r.status).json({ error: r.error }) : res.json(r.doc || r);
  const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'Ajaia Workspace' }));

  // ---- Auth ----
  app.post('/api/signup', (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!name) return res.status(400).json({ error: 'Please enter your name.' });
    if (!emailOk(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email))
      return res.status(409).json({ error: 'An account with this email already exists.' });
    const r = db.prepare('INSERT INTO users(name,email,password) VALUES(?,?,?)').run(name, email, hashPassword(password));
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(Number(r.lastInsertRowid));
    docs.create(user.id, 'Welcome to Ajaia Workspace',
      '<h1>Welcome to Ajaia Workspace</h1><p>This is your first document. Start writing, format with the toolbar, then share it with a teammate.</p>');
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  });
  app.post('/api/login', (req, res) => {
    const { email, password } = req.body || {};
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').trim().toLowerCase());
    if (!user || !verifyPassword(String(password || ''), user.password))
      return res.status(401).json({ error: 'Invalid email or password.' });
    res.json({ token: signToken(user), user: publicUser(user) });
  });
  // No email service is configured in this free deployment, so the reset
  // token is returned to the UI and clearly labelled as a simulated email.
  app.post('/api/forgot-password', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const user = db.prepare('SELECT id FROM users WHERE email=?').get(email);
    if (!user) return res.json({ ok: true, message: 'If an account exists for that email, a reset link has been sent.' });
    const token = crypto.randomBytes(24).toString('hex');
    db.prepare("UPDATE users SET reset_token=?, reset_expires=datetime('now','+1 hour') WHERE id=?").run(token, user.id);
    res.json({ ok: true, simulated: true, reset_token: token,
      message: 'Demo mode: no email service is configured, so your reset link is shown here instead of emailed.' });
  });
  app.post('/api/reset-password', (req, res) => {
    const { token, password } = req.body || {};
    if (String(password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    const user = db.prepare("SELECT id FROM users WHERE reset_token=? AND reset_expires > datetime('now')").get(String(token || ''));
    if (!user) return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
    db.prepare('UPDATE users SET password=?, reset_token=NULL, reset_expires=NULL WHERE id=?').run(hashPassword(password), user.id);
    res.json({ ok: true });
  });
  app.get('/api/me', auth, (req, res) => res.json(publicUser(req.user)));
  app.put('/api/profile', auth, (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    if (!name) return res.status(400).json({ error: 'Name cannot be empty.' });
    db.prepare('UPDATE users SET name=? WHERE id=?').run(name, req.user.id);
    res.json(publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)));
  });
  app.put('/api/settings', auth, (req, res) => {
    const theme = req.body?.theme === 'dark' ? 'dark' : 'light';
    db.prepare('UPDATE users SET theme=?, notify_shares=?, notify_comments=? WHERE id=?')
      .run(theme, req.body?.notify_shares === false ? 0 : 1, req.body?.notify_comments === false ? 0 : 1, req.user.id);
    res.json(publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)));
  });
  app.post('/api/change-password', auth, (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
    if (!verifyPassword(String(req.body?.current_password || ''), user.password))
      return res.status(400).json({ error: 'Current password is incorrect.' });
    if (String(req.body?.new_password || '').length < 6)
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    db.prepare('UPDATE users SET password=? WHERE id=?').run(hashPassword(req.body.new_password), req.user.id);
    res.json({ ok: true });
  });
  app.get('/api/users', auth, (req, res) => {
    const q = `%${String(req.query.q || '')}%`;
    res.json(db.prepare(`SELECT id,name,email,created_at FROM users
      WHERE name LIKE ? OR email LIKE ? ORDER BY name`).all(q, q));
  });

  // ---- Documents ----
  app.get('/api/documents', auth, (req, res) =>
    res.json(docs.list(req.user.id, req.query.q || '', req.query.filter || 'all', req.query.sort || 'modified')));
  app.post('/api/documents', auth, (req, res) =>
    res.status(201).json(docs.create(req.user.id, req.body?.title, req.body?.content || '')));
  app.get('/api/documents/:id', auth, (req, res) => {
    const doc = docs.get(req.params.id, req.user.id, true);
    return doc ? res.json(doc) : res.status(404).json({ error: 'Document not found.' });
  });
  app.put('/api/documents/:id', auth, (req, res) => send(res, docs.update(req.params.id, req.user.id, req.body || {})));
  app.delete('/api/documents/:id', auth, (req, res) => send(res, docs.trash(req.params.id, req.user.id)));
  app.post('/api/documents/:id/restore', auth, (req, res) => send(res, docs.restore(req.params.id, req.user.id)));
  app.delete('/api/documents/:id/permanent', auth, (req, res) => send(res, docs.remove(req.params.id, req.user.id)));
  app.post('/api/documents/:id/duplicate', auth, (req, res) => send(res, docs.duplicate(req.params.id, req.user.id)));
  app.post('/api/documents/:id/star', auth, (req, res) => send(res, docs.toggleStar(req.params.id, req.user.id)));
  app.post('/api/documents/:id/share', auth, (req, res) => send(res, docs.share(req.params.id, req.user.id, req.body?.email, req.body?.role)));
  app.delete('/api/documents/:id/share/:userId', auth, (req, res) => send(res, docs.unshare(req.params.id, req.user.id, req.params.userId)));

  // Lightweight version probe for near-real-time sync polling (3s):
  // returns only updated_at + content hash, not the full document.
  app.get('/api/documents/:id/version', auth, (req, res) => {
    const doc = docs.get(req.params.id, req.user.id);
    return doc ? res.json({ updated_at: doc.updated_at, content_hash: doc.content_hash })
      : res.status(404).json({ error: 'Document not found.' });
  });

  // ---- Comments / versions / presence ----
  app.get('/api/documents/:id/comments', auth, (req, res) => {
    const c = docs.comments(req.params.id, req.user.id);
    return c ? res.json(c) : res.status(404).json({ error: 'Document not found.' });
  });
  app.post('/api/documents/:id/comments', auth, (req, res) => {
    const r = docs.addComment(req.params.id, req.user.id, req.body?.body, req.body?.parent_id || null);
    return r.error ? res.status(r.status).json({ error: r.error }) : res.status(201).json(r.comment);
  });
  app.put('/api/comments/:id/resolve', auth, (req, res) =>
    send(res, docs.resolveComment(req.params.id, req.user.id, req.body?.resolved !== false)));
  app.delete('/api/comments/:id', auth, (req, res) => send(res, docs.deleteComment(req.params.id, req.user.id)));
  app.get('/api/documents/:id/versions', auth, (req, res) => {
    const v = docs.versions(req.params.id, req.user.id);
    return v ? res.json(v) : res.status(404).json({ error: 'Document not found.' });
  });
  app.post('/api/documents/:id/versions', auth, (req, res) => send(res, docs.snapshotNow(req.params.id, req.user.id)));
  app.post('/api/documents/:id/versions/:versionId/restore', auth, (req, res) =>
    send(res, docs.restoreVersion(req.params.id, req.params.versionId, req.user.id)));
  app.post('/api/documents/:id/presence', auth, (req, res) => {
    const p = docs.heartbeat(req.params.id, req.user.id);
    return p ? res.json(p) : res.status(404).json({ error: 'Document not found.' });
  });

  // ---- Notifications / activity ----
  app.get('/api/notifications', auth, (req, res) => res.json(docs.notifications(req.user.id)));
  app.post('/api/notifications/read-all', auth, (req, res) => res.json(docs.markAllNotificationsRead(req.user.id)));
  app.put('/api/notifications/:id/read', auth, (req, res) => res.json(docs.markNotificationRead(req.params.id, req.user.id)));
  app.get('/api/activity', auth, (req, res) => res.json(docs.activity(req.user.id)));

  // ---- Export ----
  app.get('/api/documents/:id/export', auth, (req, res) => {
    const doc = docs.get(req.params.id, req.user.id);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    const format = req.query.format === 'txt' ? 'txt' : 'md';
    const md = htmlToMarkdown(doc.content);
    const body = format === 'txt' ? md.replace(/^#+\s/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\*\[Embedded image:[^\]]*\]\*/g, '[image]').replace(/^\|[\s|:-]+\|$/gm, '') : `# ${doc.title}\n\n${md}`;
    const safe = doc.title.replace(/[^\w\- ]+/g, '').trim() || 'document';
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safe}.${format}"`);
    res.send(body);
  });

  // ---- Import: .txt/.md text, .docx base64 (validated server-side) ----
  app.post('/api/upload', auth, async (req, res) => {
    const { filename, text, base64 } = req.body || {};
    const name = String(filename || '');
    if (!/\.(txt|md|docx)$/i.test(name))
      return res.status(400).json({ error: 'Only .txt, .md and .docx files are supported.' });
    const title = name.replace(/\.(txt|md|docx)$/i, '');
    try {
      if (/\.docx$/i.test(name)) {
        if (typeof base64 !== 'string' || !base64) return res.status(400).json({ error: 'That file appears to be empty.' });
        const buffer = Buffer.from(base64, 'base64');
        if (buffer.length > 2 * 1024 * 1024) return res.status(400).json({ error: 'File is too large (max 2 MB).' });
        if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) // DOCX is a ZIP container
          return res.status(400).json({ error: 'That file is not a valid .docx document.' });
        const { value } = await mammoth.convertToHtml({ buffer });
        if (!value.trim()) return res.status(400).json({ error: 'That file appears to be empty.' });
        return res.status(201).json(docs.create(req.user.id, title, sanitizeHtml(value)));
      }
      if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'That file appears to be empty.' });
      if (Buffer.byteLength(text) > 1024 * 1024) return res.status(400).json({ error: 'File is too large (max 1 MB).' });
      return res.status(201).json(docs.create(req.user.id, title, textToHtml(text, /\.md$/i.test(name))));
    } catch {
      return res.status(400).json({ error: 'Could not read that file. Please check it and try again.' });
    }
  });

  const dist = path.join(__dirname, '../../frontend/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use((err, req, res, next) => res.status(500).json({ error: 'Something went wrong. Please try again.' }));
  return app;
}
