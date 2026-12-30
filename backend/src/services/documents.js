import crypto from 'node:crypto';
// Document service: business rules (ownership, sharing, permissions, trash,
// stars, comments, versions, notifications) separate from HTTP and storage.
export function createDocumentService(db) {
  const getDoc = (id) => db.prepare('SELECT * FROM documents WHERE id=?').get(id);
  const userById = (id) => db.prepare('SELECT id,name,email FROM users WHERE id=?').get(id);
  function access(doc, userId) {
    if (!doc) return null;
    if (doc.owner_id === userId) return 'owner';
    const s = db.prepare('SELECT role FROM shares WHERE document_id=? AND user_id=?').get(doc.id, userId);
    return s ? s.role : null;
  }
  const notify = (userId, type, message, docId) => {
    const pref = type === 'comment' ? 'notify_comments' : 'notify_shares';
    const u = db.prepare(`SELECT ${pref} p FROM users WHERE id=?`).get(userId);
    if (u && u.p) db.prepare('INSERT INTO notifications(user_id,type,message,document_id) VALUES(?,?,?,?)').run(userId, type, message, docId);
  };
  const logActivity = (userId, docId, action) =>
    db.prepare('INSERT INTO activity(user_id,document_id,action) VALUES(?,?,?)').run(userId, docId, action);
  const decorate = (doc, userId) => ({
    ...doc,
    content_hash: crypto.createHash('sha256').update(`${doc.title}\n${doc.content}`).digest('hex'),
    access: access(doc, userId),
    starred: !!db.prepare('SELECT 1 FROM stars WHERE document_id=? AND user_id=?').get(doc.id, userId),
    comment_count: db.prepare('SELECT COUNT(*) c FROM comments WHERE document_id=? AND parent_id IS NULL AND resolved=0').get(doc.id).c,
    owner: userById(doc.owner_id),
    shares: db.prepare(`SELECT u.id,u.name,u.email,s.role FROM shares s JOIN users u ON u.id=s.user_id WHERE s.document_id=?`).all(doc.id),
  });
  const snapshot = (doc, authorId) =>
    db.prepare('INSERT INTO versions(document_id,author_id,title,content) VALUES(?,?,?,?)').run(doc.id, authorId, doc.title, doc.content);

  return {
    access, decorate, notify, logActivity,
    list(userId, q = '', filter = 'all', sort = 'modified') {
      let rows = db.prepare(`
        SELECT DISTINCT d.*, o.name AS owner_name, op.opened_at AS last_opened_at
        FROM documents d
        JOIN users o ON o.id=d.owner_id
        LEFT JOIN shares s ON s.document_id=d.id
        LEFT JOIN doc_opens op ON op.document_id=d.id AND op.user_id=?
        WHERE (d.owner_id=? OR s.user_id=?)
          AND (d.title LIKE ? OR d.content LIKE ? OR o.name LIKE ?)`)
        .all(userId, userId, userId, `%${q}%`, `%${q}%`, `%${q}%`);
      const starredIds = new Set(db.prepare('SELECT document_id FROM stars WHERE user_id=?').all(userId).map((r) => r.document_id));
      if (filter === 'trash') rows = rows.filter((d) => d.trashed_at && d.owner_id === userId);
      else rows = rows.filter((d) => !d.trashed_at);
      if (filter === 'owned') rows = rows.filter((d) => d.owner_id === userId);
      if (filter === 'shared') rows = rows.filter((d) => d.owner_id !== userId);
      if (filter === 'starred') rows = rows.filter((d) => starredIds.has(d.id));
      if (filter === 'recent') rows = rows.filter((d) => d.last_opened_at)
        .sort((a, b) => String(b.last_opened_at).localeCompare(String(a.last_opened_at)));
      else if (sort === 'name') rows.sort((a, b) => a.title.localeCompare(b.title));
      else if (sort === 'owner') rows.sort((a, b) => a.owner_name.localeCompare(b.owner_name));
      else rows.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      return rows.map((d) => decorate(d, userId));
    },
    create(userId, title = 'Untitled document', content = '') {
      const t = String(title).trim().slice(0, 200) || 'Untitled document';
      const r = db.prepare('INSERT INTO documents(title,content,owner_id) VALUES(?,?,?)').run(t, String(content || ''), userId);
      const doc = getDoc(Number(r.lastInsertRowid));
      logActivity(userId, doc.id, 'created a document');
      return decorate(doc, userId);
    },
    get(id, userId, recordOpen = false) {
      const doc = getDoc(id);
      if (!access(doc, userId) || (doc.trashed_at && doc.owner_id !== userId)) return null;
      if (recordOpen) db.prepare(`INSERT INTO doc_opens(document_id,user_id,opened_at) VALUES(?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(document_id,user_id) DO UPDATE SET opened_at=CURRENT_TIMESTAMP`).run(id, userId);
      return decorate(doc, userId);
    },
    update(id, userId, { title, content }) {
      const doc = getDoc(id); const role = access(doc, userId);
      if (!role || doc.trashed_at) return { error: 'Document not found.', status: 404 };
      if (role === 'viewer') return { error: 'Viewers cannot edit this document.', status: 403 };
      const newTitle = title !== undefined ? (String(title).trim().slice(0, 200) || doc.title) : doc.title;
      const newContent = content !== undefined ? String(content) : doc.content;
      // Version snapshot of previous state on meaningful change, throttled to
      // at most one auto-snapshot per minute so autosave does not flood history.
      if (newContent !== doc.content || newTitle !== doc.title) {
        const last = db.prepare('SELECT created_at FROM versions WHERE document_id=? ORDER BY id DESC LIMIT 1').get(id);
        const lastMs = last ? Date.parse(last.created_at + 'Z') : 0;
        if (Date.now() - lastMs > 60_000) snapshot(doc, userId);
      }
      db.prepare('UPDATE documents SET title=?, content=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(newTitle, newContent, id);
      return { doc: decorate(getDoc(id), userId) };
    },
    duplicate(id, userId) {
      const doc = getDoc(id);
      if (!access(doc, userId)) return { error: 'Document not found.', status: 404 };
      return { doc: this.create(userId, `${doc.title} (copy)`, doc.content) };
    },
    toggleStar(id, userId) {
      const doc = getDoc(id);
      if (!access(doc, userId)) return { error: 'Document not found.', status: 404 };
      const existing = db.prepare('SELECT 1 FROM stars WHERE document_id=? AND user_id=?').get(id, userId);
      if (existing) db.prepare('DELETE FROM stars WHERE document_id=? AND user_id=?').run(id, userId);
      else db.prepare('INSERT INTO stars(document_id,user_id) VALUES(?,?)').run(id, userId);
      return { doc: decorate(getDoc(id), userId) };
    },
    trash(id, userId) {
      const doc = getDoc(id);
      if (!doc || doc.owner_id !== userId) return { error: 'Only the owner can move this document to trash.', status: 403 };
      db.prepare('UPDATE documents SET trashed_at=CURRENT_TIMESTAMP WHERE id=?').run(id);
      logActivity(userId, id, 'moved a document to trash');
      return { ok: true };
    },
    restore(id, userId) {
      const doc = getDoc(id);
      if (!doc || doc.owner_id !== userId) return { error: 'Only the owner can restore this document.', status: 403 };
      db.prepare('UPDATE documents SET trashed_at=NULL WHERE id=?').run(id);
      return { doc: decorate(getDoc(id), userId) };
    },
    remove(id, userId) { // permanent delete
      const doc = getDoc(id);
      if (!doc || doc.owner_id !== userId) return { error: 'Only the owner can delete this document.', status: 403 };
      db.prepare('DELETE FROM documents WHERE id=?').run(id);
      return { ok: true };
    },
    share(id, ownerId, email, role) {
      const doc = getDoc(id);
      if (!doc || doc.owner_id !== ownerId) return { error: 'Only the owner can share this document.', status: 403 };
      if (!['viewer', 'editor'].includes(role)) return { error: 'Role must be viewer or editor.', status: 400 };
      const target = db.prepare('SELECT id,name FROM users WHERE email=?').get(String(email || '').trim().toLowerCase());
      if (!target) return { error: 'No registered user with that email.', status: 404 };
      if (target.id === ownerId) return { error: 'You already own this document.', status: 400 };
      const existing = db.prepare('SELECT role FROM shares WHERE document_id=? AND user_id=?').get(id, target.id);
      db.prepare(`INSERT INTO shares(document_id,user_id,role) VALUES(?,?,?)
        ON CONFLICT(document_id,user_id) DO UPDATE SET role=excluded.role`).run(id, target.id, role);
      const owner = userById(ownerId);
      notify(target.id, 'share', existing
        ? `${owner.name} changed your access to "${doc.title}" to ${role}.`
        : `${owner.name} shared "${doc.title}" with you as ${role}.`, id);
      logActivity(ownerId, id, existing ? 'changed sharing permissions' : 'shared a document');
      return { doc: decorate(getDoc(id), ownerId) };
    },
    unshare(id, ownerId, userId) {
      const doc = getDoc(id);
      if (!doc || doc.owner_id !== ownerId) return { error: 'Only the owner can change sharing.', status: 403 };
      db.prepare('DELETE FROM shares WHERE document_id=? AND user_id=?').run(id, userId);
      const owner = userById(ownerId);
      notify(Number(userId), 'share', `${owner.name} removed your access to "${doc.title}".`, id);
      return { doc: decorate(getDoc(id), ownerId) };
    },
    comments(id, userId) {
      const doc = getDoc(id);
      if (!access(doc, userId)) return null;
      const rows = db.prepare(`SELECT c.*, u.name AS author_name, u.email AS author_email
        FROM comments c JOIN users u ON u.id=c.author_id WHERE c.document_id=? ORDER BY c.created_at, c.id`).all(id);
      const roots = rows.filter((r) => !r.parent_id).map((r) => ({ ...r, replies: rows.filter((x) => x.parent_id === r.id) }));
      return roots;
    },
    addComment(id, userId, body, parentId = null) {
      const doc = getDoc(id);
      if (!access(doc, userId)) return { error: 'Document not found.', status: 404 };
      const text = String(body || '').trim().slice(0, 2000);
      if (!text) return { error: 'Comment cannot be empty.', status: 400 };
      if (parentId && !db.prepare('SELECT 1 FROM comments WHERE id=? AND document_id=?').get(parentId, id))
        return { error: 'Parent comment not found.', status: 404 };
      const r = db.prepare('INSERT INTO comments(document_id,author_id,parent_id,body) VALUES(?,?,?,?)').run(id, userId, parentId, text);
      const author = userById(userId);
      const recipients = new Set([doc.owner_id, ...db.prepare('SELECT user_id FROM shares WHERE document_id=?').all(id).map((s) => s.user_id)]);
      recipients.delete(userId);
      for (const rid of recipients) notify(rid, 'comment', `${author.name} ${parentId ? 'replied to a comment' : 'commented'} on "${doc.title}".`, id);
      logActivity(userId, id, parentId ? 'replied to a comment' : 'commented on a document');
      return { comment: db.prepare('SELECT * FROM comments WHERE id=?').get(Number(r.lastInsertRowid)) };
    },
    resolveComment(commentId, userId, resolved) {
      const c = db.prepare('SELECT * FROM comments WHERE id=?').get(commentId);
      if (!c) return { error: 'Comment not found.', status: 404 };
      const doc = getDoc(c.document_id);
      if (!access(doc, userId)) return { error: 'Document not found.', status: 404 };
      db.prepare('UPDATE comments SET resolved=? WHERE id=?').run(resolved ? 1 : 0, commentId);
      return { ok: true };
    },
    deleteComment(commentId, userId) {
      const c = db.prepare('SELECT * FROM comments WHERE id=?').get(commentId);
      if (!c) return { error: 'Comment not found.', status: 404 };
      if (c.author_id !== userId) return { error: 'You can only delete your own comments.', status: 403 };
      db.prepare('DELETE FROM comments WHERE id=?').run(commentId);
      return { ok: true };
    },
    versions(id, userId) {
      const doc = getDoc(id);
      if (!access(doc, userId)) return null;
      return db.prepare(`SELECT v.id,v.document_id,v.title,v.content,v.created_at,u.name AS author_name
        FROM versions v LEFT JOIN users u ON u.id=v.author_id WHERE v.document_id=? ORDER BY v.id DESC`).all(id);
    },
    snapshotNow(id, userId) {
      const doc = getDoc(id); const role = access(doc, userId);
      if (!role) return { error: 'Document not found.', status: 404 };
      if (role === 'viewer') return { error: 'Viewers cannot create versions.', status: 403 };
      snapshot(doc, userId);
      return { versions: this.versions(id, userId) };
    },
    restoreVersion(id, versionId, userId) {
      const doc = getDoc(id); const role = access(doc, userId);
      if (!role) return { error: 'Document not found.', status: 404 };
      if (role === 'viewer') return { error: 'Viewers cannot restore versions.', status: 403 };
      const v = db.prepare('SELECT * FROM versions WHERE id=? AND document_id=?').get(versionId, id);
      if (!v) return { error: 'Version not found.', status: 404 };
      snapshot(doc, userId); // keep current state recoverable
      db.prepare('UPDATE documents SET title=?, content=?, updated_at=CURRENT_TIMESTAMP WHERE id=?').run(v.title, v.content, id);
      logActivity(userId, id, 'restored a previous version');
      return { doc: decorate(getDoc(id), userId) };
    },
    heartbeat(id, userId) {
      const doc = getDoc(id);
      if (!access(doc, userId)) return null;
      db.prepare(`INSERT INTO presence(document_id,user_id,last_seen) VALUES(?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(document_id,user_id) DO UPDATE SET last_seen=CURRENT_TIMESTAMP`).run(id, userId);
      return db.prepare(`SELECT u.id,u.name,u.email,p.last_seen FROM presence p JOIN users u ON u.id=p.user_id
        WHERE p.document_id=? AND p.last_seen >= datetime('now','-30 seconds')`).all(id);
    },
    notifications(userId) {
      return db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50').all(userId);
    },
    markNotificationRead(id, userId) {
      db.prepare('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?').run(id, userId);
      return { ok: true };
    },
    markAllNotificationsRead(userId) {
      db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(userId);
      return { ok: true };
    },
    activity(userId) {
      return db.prepare(`SELECT a.*, u.name AS actor_name, d.title AS document_title
        FROM activity a LEFT JOIN users u ON u.id=a.user_id LEFT JOIN documents d ON d.id=a.document_id
        WHERE a.document_id IN (SELECT id FROM documents WHERE owner_id=?
          UNION SELECT document_id FROM shares WHERE user_id=?) OR a.user_id=?
        ORDER BY a.id DESC LIMIT 30`).all(userId, userId, userId);
    },
  };
}
