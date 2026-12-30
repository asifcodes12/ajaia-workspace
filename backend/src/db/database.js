import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Salted scrypt password hashing; legacy sha256 hashes still verify so
// existing local databases keep working after upgrade.
export const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}
export function verifyPassword(password, stored) {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const [, salt, expected] = stored.split(':');
    const actual = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  }
  return stored === hash(String(password));
}
const addColumn = (db, table, col, def) => {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
};

// On Vercel the filesystem is read-only except /tmp, and /tmp is ephemeral:
// the SQLite file lives there and seed data recreates on cold start.
const defaultDbPath = () => process.env.DB_PATH
  || (process.env.VERCEL ? '/tmp/ajaia-workspace.db' : path.join(__dirname, '../../data.db'));
export function createDb(file = defaultDbPath()) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT);
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '',
      owner_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS shares (
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      role TEXT NOT NULL CHECK(role IN ('viewer','editor')),
      PRIMARY KEY(document_id,user_id));
    CREATE TABLE IF NOT EXISTS stars (
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(document_id,user_id));
    CREATE TABLE IF NOT EXISTS doc_opens (
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      opened_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(document_id,user_id));
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
      body TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS versions (
      id INTEGER PRIMARY KEY,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      author_id INTEGER REFERENCES users(id),
      title TEXT NOT NULL, content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      type TEXT NOT NULL, message TEXT NOT NULL,
      document_id INTEGER REFERENCES documents(id) ON DELETE CASCADE,
      is_read INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id),
      document_id INTEGER REFERENCES documents(id) ON DELETE CASCADE,
      action TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS presence (
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      last_seen TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(document_id,user_id));
    CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
    CREATE INDEX IF NOT EXISTS idx_shares_user ON shares(user_id);
    CREATE INDEX IF NOT EXISTS idx_comments_doc ON comments(document_id);
    CREATE INDEX IF NOT EXISTS idx_versions_doc ON versions(document_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);
  addColumn(db, 'users', 'theme', "TEXT NOT NULL DEFAULT 'light'");
  addColumn(db, 'users', 'notify_shares', 'INTEGER NOT NULL DEFAULT 1');
  addColumn(db, 'users', 'notify_comments', 'INTEGER NOT NULL DEFAULT 1');
  addColumn(db, 'users', 'reset_token', 'TEXT');
  addColumn(db, 'users', 'reset_expires', 'TEXT');
  addColumn(db, 'users', 'created_at', 'TEXT');
  addColumn(db, 'documents', 'trashed_at', 'TEXT');

  const seed = db.prepare('INSERT OR IGNORE INTO users(name,email,password) VALUES(?,?,?)');
  seed.run('Asif Ali', 'asif@ajaia-docs.app', hashPassword('asif1234'));
  seed.run('Sara Khan', 'sara@ajaia-docs.app', hashPassword('sara1234'));
  seed.run('Ahmed Raza', 'ahmed@ajaia-docs.app', hashPassword('ahmed1234'));
  const uid = (email) => db.prepare('SELECT id FROM users WHERE email=?').get(email).id;
  const asif = uid('asif@ajaia-docs.app'), sara = uid('sara@ajaia-docs.app'), ahmed = uid('ahmed@ajaia-docs.app');

  const ensureDoc = (title, content, owner) => {
    const existing = db.prepare('SELECT id FROM documents WHERE title=? AND owner_id=?').get(title, owner);
    if (existing) return existing.id;
    return Number(db.prepare('INSERT INTO documents(title,content,owner_id) VALUES(?,?,?)').run(title, content, owner).lastInsertRowid);
  };
  const welcome = ensureDoc('Welcome to Ajaia Workspace',
    '<h1>Welcome to Ajaia Workspace</h1><p>A collaborative document workspace. Try <strong>bold</strong>, <em>italic</em>, <u>underline</u>, headings, lists, comments and version history.</p><ul><li>Create and rename documents</li><li>Import a .txt, .md or .docx file</li><li>Share with Sara or Ahmed as viewer or editor</li></ul><p>Everything autosaves and survives a refresh.</p>', asif);
  const brief = ensureDoc('Q1 Product Launch Brief',
    '<h1>Q1 Product Launch Brief</h1><h2>Goal</h2><p>Ship the collaborative editor to pilot teams and measure weekly active editors.</p><h2>Scope</h2><ul><li>Document creation, sharing and comments</li><li>Version history and export</li><li>Out of scope: billing</li></ul><h2>Timeline</h2><ol><li>Week 1 — pilot invites</li><li>Week 2 — feedback review</li><li>Week 4 — general availability decision</li></ol>', asif);
  const notes = ensureDoc('Design Review — Meeting Notes',
    '<h1>Design Review</h1><p><strong>Attendees:</strong> Asif, Sara, Ahmed</p><h2>Decisions</h2><ul><li>Sidebar navigation with Recent, Starred and Trash</li><li>Comments panel inside the editor</li></ul><h2>Action items</h2><ol><li>Asif — ship version history</li><li>Sara — review sharing copy</li></ol>', sara);
  const roadmap = ensureDoc('Engineering Roadmap 2027',
    '<h1>Engineering Roadmap 2027</h1><p>Priorities: real-time collaboration, offline editing, and granular permissions.</p><blockquote>Depth in a few important areas beats shallow coverage everywhere.</blockquote>', ahmed);

  const share = db.prepare('INSERT OR IGNORE INTO shares(document_id,user_id,role) VALUES(?,?,?)');
  share.run(brief, sara, 'editor'); share.run(welcome, sara, 'viewer');
  share.run(notes, asif, 'editor'); share.run(roadmap, asif, 'viewer');
  const star = db.prepare('INSERT OR IGNORE INTO stars(document_id,user_id) VALUES(?,?)');
  star.run(brief, asif); star.run(notes, asif);

  if (!db.prepare('SELECT COUNT(*) c FROM comments').get().c) {
    const c = Number(db.prepare('INSERT INTO comments(document_id,author_id,body) VALUES(?,?,?)')
      .run(brief, sara, 'Timeline looks good. Can we add a feedback checkpoint after week 2?').lastInsertRowid);
    db.prepare('INSERT INTO comments(document_id,author_id,parent_id,body) VALUES(?,?,?,?)')
      .run(brief, asif, c, 'Added — week 2 feedback review is in the plan.');
    db.prepare('INSERT INTO comments(document_id,author_id,body) VALUES(?,?,?)')
      .run(notes, asif, 'Sidebar structure approved. Shipping this week.');
  }
  if (!db.prepare('SELECT COUNT(*) c FROM versions').get().c) {
    db.prepare('INSERT INTO versions(document_id,author_id,title,content) VALUES(?,?,?,?)')
      .run(brief, asif, 'Q1 Product Launch Brief', '<h1>Q1 Product Launch Brief</h1><p>First draft — goal and scope only.</p>');
  }
  if (!db.prepare('SELECT COUNT(*) c FROM notifications').get().c) {
    const n = db.prepare('INSERT INTO notifications(user_id,type,message,document_id) VALUES(?,?,?,?)');
    n.run(asif, 'share', 'Sara Khan shared "Design Review — Meeting Notes" with you as editor.', notes);
    n.run(asif, 'comment', 'Sara Khan commented on "Q1 Product Launch Brief".', brief);
    const a = db.prepare('INSERT INTO activity(user_id,document_id,action) VALUES(?,?,?)');
    a.run(sara, notes, 'shared a document'); a.run(asif, brief, 'created a document');
  }
  return db;
}
