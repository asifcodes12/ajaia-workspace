import crypto from 'node:crypto';
const SECRET = process.env.AUTH_SECRET || 'ajaia-workspace-dev-secret-change-in-production';
export const signToken = (user) => {
  const payload = Buffer.from(JSON.stringify({ id: user.id, email: user.email, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
};
export function requireAuth(db) {
  return (req, res, next) => {
    try {
      const token = (req.headers.authorization || '').replace('Bearer ', '');
      const [payload, sig] = token.split('.');
      const expected = payload ? crypto.createHmac('sha256', SECRET).update(payload).digest('base64url') : '';
      if (!payload || !sig || sig.length !== expected.length ||
          !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
        return res.status(401).json({ error: 'Please sign in.' });
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (data.exp && data.exp < Date.now()) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      req.user = db.prepare('SELECT id,name,email,theme,notify_shares,notify_comments,created_at FROM users WHERE id=?').get(data.id);
      if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
      next();
    } catch { return res.status(401).json({ error: 'Please sign in.' }); }
  };
}
