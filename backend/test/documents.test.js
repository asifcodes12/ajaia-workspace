import test from 'node:test';
import assert from 'node:assert';
import { createDb, hashPassword, verifyPassword } from '../src/db/database.js';
import { createDocumentService } from '../src/services/documents.js';
import { textToHtml, htmlToMarkdown, sanitizeHtml, createApp } from '../src/app.js';

const db = createDb(':memory:');
const docs = createDocumentService(db);
const user = (email) => db.prepare('SELECT id FROM users WHERE email=?').get(email).id;
const asif = user('asif@ajaia-docs.app'), sara = user('sara@ajaia-docs.app'), ahmed = user('ahmed@ajaia-docs.app');

test('password hashing: scrypt verifies, wrong password fails', () => {
  const stored = hashPassword('secret123');
  assert.ok(stored.startsWith('scrypt:'));
  assert.equal(verifyPassword('secret123', stored), true);
  assert.equal(verifyPassword('wrong', stored), false);
});

test('document CRUD + persistence shape', () => {
  const doc = docs.create(asif, 'Plan', '<p>Hello <strong>world</strong></p>');
  assert.equal(docs.get(doc.id, asif).title, 'Plan');
  const updated = docs.update(doc.id, asif, { title: 'Plan v2', content: '<h1>Hi</h1>' });
  assert.equal(updated.doc.title, 'Plan v2');
  assert.equal(docs.trash(doc.id, sara).status, 403);
  assert.equal(docs.trash(doc.id, asif).ok, true);
  assert.equal(docs.remove(doc.id, asif).ok, true);
});

test('sharing: viewer read-only, editor edits, outsider blocked, revoke works', () => {
  const doc = docs.create(asif, 'Shared doc', '<p>secret</p>');
  assert.equal(docs.get(doc.id, sara), null);
  docs.share(doc.id, asif, 'sara@ajaia-docs.app', 'viewer');
  assert.equal(docs.get(doc.id, sara).access, 'viewer');
  assert.equal(docs.update(doc.id, sara, { content: '<p>hacked</p>' }).status, 403);
  docs.share(doc.id, asif, 'ahmed@ajaia-docs.app', 'editor');
  assert.equal(docs.update(doc.id, ahmed, { content: '<p>edited</p>' }).doc.content, '<p>edited</p>');
  assert.equal(docs.share(doc.id, sara, 'ahmed@ajaia-docs.app', 'editor').status, 403);
  docs.unshare(doc.id, asif, sara);
  assert.equal(docs.get(doc.id, sara), null);
  // share created a notification for the recipient
  assert.ok(docs.notifications(ahmed).some((n) => n.type === 'share'));
});

test('trash, restore, star, duplicate, recent, search', () => {
  const doc = docs.create(asif, 'Quarterly Budget', '<p>revenue forecast</p>');
  docs.toggleStar(doc.id, asif);
  assert.ok(docs.list(asif, '', 'starred').some((d) => d.id === doc.id));
  const copy = docs.duplicate(doc.id, asif).doc;
  assert.match(copy.title, /\(copy\)$/);
  docs.get(doc.id, asif, true);
  assert.ok(docs.list(asif, '', 'recent').some((d) => d.id === doc.id));
  assert.ok(docs.list(asif, 'revenue').some((d) => d.id === doc.id)); // content search
  assert.ok(docs.list(asif, 'Asif').length > 0); // owner search
  docs.trash(doc.id, asif);
  assert.ok(!docs.list(asif, '', 'owned').some((d) => d.id === doc.id));
  assert.ok(docs.list(asif, '', 'trash').some((d) => d.id === doc.id));
  docs.restore(doc.id, asif);
  assert.ok(docs.list(asif, '', 'owned').some((d) => d.id === doc.id));
});

test('comments: add, reply, resolve, delete own only', () => {
  const doc = docs.create(asif, 'Commented', '<p>text</p>');
  docs.share(doc.id, asif, 'sara@ajaia-docs.app', 'viewer');
  const c = docs.addComment(doc.id, sara, 'Nice work').comment;
  docs.addComment(doc.id, asif, 'Thanks!', c.id);
  const list = docs.comments(doc.id, asif);
  assert.equal(list.length, 1);
  assert.equal(list[0].replies.length, 1);
  assert.equal(docs.deleteComment(c.id, ahmed).status, 403);
  docs.resolveComment(c.id, asif, true);
  assert.equal(docs.comments(doc.id, asif)[0].resolved, 1);
  docs.resolveComment(c.id, asif, false);
  assert.equal(docs.comments(doc.id, asif)[0].resolved, 0);
  assert.equal(docs.comments(doc.id, ahmed), null); // outsider cannot read comments
});

test('version history: snapshot, list, restore', () => {
  const doc = docs.create(asif, 'Versioned', '<p>v1</p>');
  docs.snapshotNow(doc.id, asif);
  docs.update(doc.id, asif, { content: '<p>v2 changed</p>' });
  const versions = docs.versions(doc.id, asif);
  assert.ok(versions.length >= 1);
  const v1 = versions.find((v) => v.content.includes('v1'));
  const restored = docs.restoreVersion(doc.id, v1.id, asif);
  assert.match(restored.doc.content, /v1/);
});

test('markdown conversion escapes HTML; export and sanitize work', () => {
  const html = textToHtml('# Title\n- one\n<script>alert(1)</script>', true);
  assert.match(html, /<h1>Title<\/h1>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(htmlToMarkdown('<h1>Hi</h1><p><strong>bold</strong></p>'), /# Hi/);
  assert.doesNotMatch(sanitizeHtml('<p onclick="x()">a</p><script>b</script>'), /onclick|script/);
});

test('API: signup, login, protected route, upload validation, docx magic check', async () => {
  const app = createApp(createDb(':memory:'));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const noAuth = await fetch(`${base}/api/documents`);
    assert.equal(noAuth.status, 401);
    const signup = await fetch(`${base}/api/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email: 'test@example.com', password: 'secret123' }) });
    assert.equal(signup.status, 201);
    const { token } = await signup.json();
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const badUpload = await fetch(`${base}/api/upload`, { method: 'POST', headers: auth,
      body: JSON.stringify({ filename: 'evil.exe', text: 'x' }) });
    assert.equal(badUpload.status, 400);
    const fakeDocx = await fetch(`${base}/api/upload`, { method: 'POST', headers: auth,
      body: JSON.stringify({ filename: 'fake.docx', base64: Buffer.from('not a zip').toString('base64') }) });
    assert.equal(fakeDocx.status, 400);
    const goodUpload = await fetch(`${base}/api/upload`, { method: 'POST', headers: auth,
      body: JSON.stringify({ filename: 'notes.md', text: '# Hello\n- one' }) });
    assert.equal(goodUpload.status, 201);
    const forgot = await fetch(`${base}/api/forgot-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com' }) });
    const { reset_token } = await forgot.json();
    const reset = await fetch(`${base}/api/reset-password`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: reset_token, password: 'newsecret123' }) });
    assert.equal(reset.status, 200);
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'newsecret123' }) });
    assert.equal(login.status, 200);
  } finally { server.close(); }
});

test('export: markdown tables and images; version probe hash changes on edit', async () => {
  const md = htmlToMarkdown('<table><tbody><tr><th>Name</th><th>Role</th></tr><tr><td>Asif</td><td>Editor</td></tr></tbody></table><p><img src="https://example.com/a.png" alt="diagram"></p><p><img src="data:image/png;base64,iVBORw0KGgo=" alt="upload.png"></p>');
  assert.match(md, /\| Name \| Role \|/);
  assert.match(md, /\| --- \| --- \|/);
  assert.match(md, /\| Asif \| Editor \|/);
  assert.match(md, /!\[diagram\]\(https:\/\/example\.com\/a\.png\)/);
  assert.match(md, /Embedded image: upload\.png/);
  assert.doesNotMatch(md, /base64/);
  const db = createDb(':memory:');
  const app = createApp(db);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'asif@ajaia-docs.app', password: 'asif1234' }) });
    const { token } = await login.json();
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const created = await (await fetch(`${base}/api/documents`, { method: 'POST', headers: auth,
      body: JSON.stringify({ title: 'Sync probe', content: '<p>one</p>' }) })).json();
    const v1 = await (await fetch(`${base}/api/documents/${created.id}/version`, { headers: auth })).json();
    assert.equal(v1.content_hash, created.content_hash);
    await fetch(`${base}/api/documents/${created.id}`, { method: 'PUT', headers: auth,
      body: JSON.stringify({ title: 'Sync probe', content: '<p>two</p>' }) });
    const v2 = await (await fetch(`${base}/api/documents/${created.id}/version`, { headers: auth })).json();
    assert.notEqual(v2.content_hash, v1.content_hash);
    const noAuth = await fetch(`${base}/api/documents/${created.id}/version`);
    assert.equal(noAuth.status, 401);
  } finally { server.close(); }
});
