const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

const BLOOD_GROUPS = ['A+','A-','B+','B-','AB+','AB-','O+','O-'];

function generateToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// POST /api/auth/register
const register = async (req, res) => {
  try {
    const { name, email, phone, password, blood_group, city, latitude, longitude } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!BLOOD_GROUPS.includes(blood_group)) {
      return res.status(400).json({ error: 'Invalid blood group' });
    }

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const password_hash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, blood_group, city, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, name, email, blood_group, city, role, last_donation_date, created_at`,
      [
        name,
        normalizedEmail,
        phone || null,
        password_hash,
        blood_group,
        city || null,
        latitude || null,
        longitude || null,
      ]
    );

    const user = result.rows[0];
    const token = generateToken(user.id);

    res.status(201).json({ user, token });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
};

// POST /api/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email.toLowerCase()]
    );
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.is_banned) {
      return res.status(403).json({ error: 'Your account has been banned' });
    }
    if (user.is_removed) {
      return res.status(403).json({ error: 'Your account has been removed by admin' });
    }

    const token = generateToken(user.id);
    const { password_hash, ...safeUser } = user;

    res.json({ user: safeUser, token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, email, phone, blood_group, city, role, is_verified, 
              last_donation_date, is_removed, removed_reason, created_at
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

// PUT /api/auth/profile
const updateProfile = async (req, res) => {
  try {
    const { name, phone, city, latitude, longitude, last_donation_date } = req.body;
    const result = await pool.query(
      `UPDATE users
       SET name=$1, phone=$2, city=$3, latitude=$4, longitude=$5, last_donation_date=$6
       WHERE id=$7
       RETURNING id, name, email, phone, blood_group, city, role, is_verified, last_donation_date`,
      [
        name,
        phone || null,
        city || null,
        latitude || null,
        longitude || null,
        last_donation_date || null,
        req.user.id,
      ]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

// GET /api/auth/notifications
const getNotifications = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};

// PUT /api/auth/notifications/read
const markNotificationsRead = async (req, res) => {
  try {
    await pool.query(
      `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications read' });
  }
};

// GET /api/auth/reports
const getMyReports = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         rp.id,
         rp.reason,
         rp.created_at,
         rp.is_deleted,
         rp.deleted_at,
         rp.admin_delete_reason,
         r.id AS request_id,
         r.hospital_name,
         r.blood_group,
         r.status AS request_status,
         d.name AS deleted_by_name
       FROM reports rp
       JOIN blood_requests r ON r.id = rp.request_id
       LEFT JOIN users d ON d.id = rp.deleted_by
       WHERE rp.reporter_id = $1
       ORDER BY rp.created_at DESC
       LIMIT 200`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
  getNotifications,
  markNotificationsRead,
  getMyReports,
};
