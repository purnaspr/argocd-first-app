const express = require('express');
const cors = require('cors');
const { pool } = require('./db');
const { initDB } = require('./seed');
const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT || 5000);
const APP_VERSION = process.env.APP_VERSION || 'v2.0.0';
let isHealthy = true;
let dbReady = false;

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ---------- DevOps / probes ----------
app.get('/api/health', async (req, res) => {
  if (!isHealthy) {
    return res.status(500).json({ status: 'UNHEALTHY', version: APP_VERSION });
  }
  if (!dbReady) {
    return res.status(503).json({ status: 'STARTING', db: 'INITIALIZING', version: APP_VERSION });
  }
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'UP', db: 'CONNECTED', version: APP_VERSION });
  } catch (err) {
    res.status(503).json({ status: 'DOWN', db: 'DISCONNECTED', version: APP_VERSION, error: err.message });
  }
});

app.get('/api/live', (req, res) => {
  if (!isHealthy) return res.status(500).json({ status: 'UNHEALTHY', version: APP_VERSION });
  res.status(200).json({ status: 'LIVE', version: APP_VERSION });
});

// Used for ArgoCD rollout / rollback demos
app.post('/api/simulate-failure', (req, res) => {
  isHealthy = false;
  res.json({ message: 'Health set to UNHEALTHY for rollback testing.' });
});

app.post('/api/simulate-recovery', (req, res) => {
  isHealthy = true;
  res.json({ message: 'Health restored to HEALTHY.' });
});

// ---------- API info ----------
app.get('/api', (req, res) => {
  res.json({
    name: 'CloudKart E-Commerce API',
    version: APP_VERSION,
    endpoints: {
      auth: ['/api/auth/register', '/api/auth/login', '/api/auth/me'],
      catalog: ['/api/categories', '/api/products', '/api/products/:id', '/api/coupons'],
      cart: ['/api/cart', '/api/cart/items', '/api/cart/merge', '/api/wishlist', '/api/addresses'],
      orders: ['/api/orders', '/api/orders/:id', '/api/orders/:id/cancel'],
      admin: ['/api/admin/stats', '/api/admin/products', '/api/admin/orders', '/api/admin/customers'],
    },
  });
});

// ---------- Routes ----------
app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api', cartRoutes);
app.use('/api', orderRoutes);
app.use('/api/admin', adminRoutes);

// 404 for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

// ---------- Central error handler ----------
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body' });
  }
  if (err && err.status) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error' });
});

// Keep trying to initialize the schema/seed data until PostgreSQL is reachable.
// (Pods may start before the database is ready, e.g. while an image is being pulled.)
async function startDatabaseInit() {
  try {
    await initDB(5);
    dbReady = true;
  } catch (err) {
    console.error('Database initialization failed, retrying in 5s:', err.message);
    setTimeout(startDatabaseInit, 5000);
  }
}

const server = app.listen(PORT, () => {
  console.log(`CloudKart Store Backend (${APP_VERSION}) running on port ${PORT}`);
  startDatabaseInit();
});

function shutdown() {
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
