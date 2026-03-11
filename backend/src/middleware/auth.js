const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

// Verify JWT and attach user to req
const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query(
      'SELECT id, name, email, blood_group, role, is_banned, is_removed FROM users WHERE id = $1',
      [decoded.userId]
    );
    if (!result.rows[0]) return res.status(401).json({ error: 'User not found' });
    if (result.rows[0].is_banned) return res.status(403).json({ error: 'Account banned' });
    if (result.rows[0].is_removed) return res.status(403).json({ error: 'Account removed by admin' });

    req.user = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// Require admin role
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

// Try to authenticate if a token exists, but do not fail the request if token is missing/invalid.
const optionalAuthenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return next();

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query(
      'SELECT id, name, email, blood_group, role, is_banned, is_removed FROM users WHERE id = $1',
      [decoded.userId]
    );
    if (!result.rows[0] || result.rows[0].is_banned || result.rows[0].is_removed) return next();
    req.user = result.rows[0];
  } catch (err) {
    // Ignore invalid token for optional auth routes.
  }
  next();
};

module.exports = { authenticate, requireAdmin, optionalAuthenticate };
