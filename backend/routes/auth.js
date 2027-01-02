const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { signToken, authRequired, userOut } = require('../middleware/auth');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');

    if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (phone && !/^[0-9+\-\s]{6,16}$/.test(phone)) {
      return res.status(400).json({ error: 'Please enter a valid phone number' });
    }

    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows[0]) return res.status(409).json({ error: 'An account with this email already exists' });

    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'user')
       RETURNING id, name, email, phone, role, created_at`,
      [name, email, phone || null, hash]
    );
    const user = rows[0];
    const token = signToken(user);
    res.status(201).json({ message: 'Account created successfully', token, user: userOut(user) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid email or password' });

    const token = signToken(user);
    res.json({ message: 'Login successful', token, user: userOut(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authRequired, async (req, res) => {
  res.json({ user: userOut(req.user) });
});

router.put('/me', authRequired, async (req, res, next) => {
  try {
    const name = String(req.body.name || req.user.name).trim();
    const phone = req.body.phone !== undefined ? String(req.body.phone || '').trim() : req.user.phone;
    if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name' });
    const { rows } = await pool.query(
      'UPDATE users SET name = $1, phone = $2 WHERE id = $3 RETURNING id, name, email, phone, role, created_at',
      [name, phone || null, req.user.id]
    );
    res.json({ message: 'Profile updated', user: userOut(rows[0]) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
