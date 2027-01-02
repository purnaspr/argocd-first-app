const express = require('express');
const { pool } = require('../db');
const { authRequired, adminRequired } = require('../middleware/auth');
const { ORDER_STATUSES, httpError, productOut, orderOut, slugify } = require('../utils');

const router = express.Router();
router.use(authRequired, adminRequired);

const ITEMS_JSON = `COALESCE(
  json_agg(
    json_build_object(
      'id', oi.id,
      'product_id', oi.product_id,
      'product_name', oi.product_name,
      'product_image', oi.product_image,
      'price', oi.price,
      'quantity', oi.quantity
    ) ORDER BY oi.id
  ) FILTER (WHERE oi.id IS NOT NULL),
  '[]'::json
) AS items`;

const PRODUCT_SELECT = `SELECT p.*, c.name AS category_name, c.slug AS category_slug
  FROM products p LEFT JOIN categories c ON c.id = p.category_id`;

async function getProductById(id) {
  const { rows } = await pool.query(`${PRODUCT_SELECT} WHERE p.id = $1`, [id]);
  return rows[0] ? productOut(rows[0]) : null;
}

async function getOrderById(orderId, client = pool) {
  const { rows } = await client.query(
    `SELECT o.*, MAX(u.email) AS user_email, ${ITEMS_JSON}
     FROM orders o
     LEFT JOIN users u ON u.id = o.user_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1 GROUP BY o.id`,
    [orderId]
  );
  if (!rows[0]) return null;
  const out = orderOut(rows[0]);
  out.user_email = rows[0].user_email;
  return out;
}

// ---------- Dashboard stats ----------
router.get('/stats', async (req, res, next) => {
  try {
    const [countsRes, revenueRes, statusRes, recentRes, topRes, salesRes, lowStockRes] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM products) AS products,
          (SELECT COUNT(*)::int FROM users) AS users,
          (SELECT COUNT(*)::int FROM orders) AS orders,
          (SELECT COUNT(*)::int FROM products WHERE stock < 10) AS low_stock,
          (SELECT COUNT(*)::int FROM orders WHERE order_status NOT IN ('DELIVERED', 'CANCELLED')) AS active_orders
      `),
      pool.query(`
        SELECT COALESCE(SUM(total_amount), 0)::numeric AS revenue,
               COALESCE(SUM(subtotal), 0)::numeric AS gross_sales
        FROM orders WHERE payment_status = 'PAID' AND order_status <> 'CANCELLED'
      `),
      pool.query(`SELECT order_status, COUNT(*)::int AS count FROM orders GROUP BY order_status`),
      pool.query(`
        SELECT o.id, o.order_number, o.customer_name, o.total_amount, o.order_status, o.payment_status, o.created_at
        FROM orders o ORDER BY o.created_at DESC LIMIT 5
      `),
      pool.query(`
        SELECT oi.product_name, SUM(oi.quantity)::int AS units_sold,
               COALESCE(SUM(oi.price * oi.quantity), 0)::numeric AS revenue
        FROM order_items oi JOIN orders o ON o.id = oi.order_id
        WHERE o.order_status <> 'CANCELLED'
        GROUP BY oi.product_name ORDER BY units_sold DESC, revenue DESC LIMIT 5
      `),
      pool.query(`
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
               COALESCE(SUM(o.total_amount), 0)::numeric AS revenue,
               COUNT(o.id)::int AS orders
        FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') AS d(day)
        LEFT JOIN orders o ON o.created_at::date = d.day AND o.order_status <> 'CANCELLED'
        GROUP BY d.day ORDER BY d.day ASC
      `),
      pool.query(`SELECT id, name, stock, image_url FROM products WHERE stock < 10 ORDER BY stock ASC LIMIT 6`),
    ]);

    const counts = countsRes.rows[0];
    const statusCounts = {};
    for (const row of statusRes.rows) statusCounts[row.order_status] = row.count;

    res.json({
      stats: {
        revenue: Number(revenueRes.rows[0].revenue),
        gross_sales: Number(revenueRes.rows[0].gross_sales),
        products: counts.products,
        users: counts.users,
        orders: counts.orders,
        low_stock: counts.low_stock,
        active_orders: counts.active_orders,
        status_counts: statusCounts,
        recent_orders: recentRes.rows.map((o) => ({ ...o, total_amount: Number(o.total_amount) })),
        top_products: topRes.rows.map((p) => ({
          ...p,
          revenue: Number(p.revenue),
        })),
        sales_last_7_days: salesRes.rows.map((d) => ({
          ...d,
          revenue: Number(d.revenue),
        })),
        low_stock_products: lowStockRes.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Products CRUD ----------
router.get('/products', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const params = [];
    let where = '';
    if (search) {
      params.push(`%${search}%`);
      where = `WHERE p.name ILIKE $1 OR p.brand ILIKE $1`;
    }
    const { rows } = await pool.query(`${PRODUCT_SELECT} ${where} ORDER BY p.id DESC LIMIT 300`, params);
    res.json({ products: rows.map(productOut) });
  } catch (err) {
    next(err);
  }
});

async function validateProductInput(body, existing = null) {
  const pick = (key, fallback) => (body[key] !== undefined ? body[key] : existing ? existing[key] : fallback);

  const name = String(pick('name', '')).trim();
  const brand = String(pick('brand', 'CloudKart')).trim() || 'CloudKart';
  const categoryId = parseInt(pick('category_id', NaN), 10);
  const price = Number(pick('price', NaN));
  const originalPrice = Number(pick('original_price', price));
  const stock = parseInt(pick('stock', 0), 10);
  const description = String(pick('description', '')).trim();
  const imageUrl = String(pick('image_url', '/placeholder.svg')).trim() || '/placeholder.svg';
  const isFeatured = Boolean(pick('is_featured', false));

  let images = pick('images', []);
  if (typeof images === 'string') images = images.split('\n');
  if (!Array.isArray(images)) images = [];
  images = images.map((s) => String(s).trim()).filter(Boolean).slice(0, 10);

  let highlights = pick('highlights', []);
  if (typeof highlights === 'string') highlights = highlights.split('\n');
  if (!Array.isArray(highlights)) highlights = [];
  highlights = highlights.map((s) => String(s).trim()).filter(Boolean).slice(0, 20);

  if (name.length < 2) throw httpError(400, 'Product name must be at least 2 characters');
  if (!Number.isInteger(categoryId)) throw httpError(400, 'Please select a category');
  if (!Number.isFinite(price) || price <= 0) throw httpError(400, 'Price must be greater than 0');
  if (!Number.isFinite(originalPrice) || originalPrice < price) {
    throw httpError(400, 'Original price (MRP) must be greater than or equal to the selling price');
  }
  if (!Number.isInteger(stock) || stock < 0) throw httpError(400, 'Stock must be 0 or more');

  const catRes = await pool.query('SELECT id FROM categories WHERE id = $1', [categoryId]);
  if (!catRes.rows[0]) throw httpError(400, 'Selected category does not exist');

  return {
    name,
    brand,
    categoryId,
    price,
    originalPrice,
    stock,
    description,
    imageUrl,
    images,
    highlights,
    isFeatured,
  };
}

async function uniqueSlug(name) {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const res = await pool.query('SELECT 1 FROM products WHERE slug = $1', [slug]);
    if (!res.rows[0]) return slug;
    slug = `${base}-${suffix++}`;
  }
}

router.post('/products', async (req, res, next) => {
  try {
    const input = await validateProductInput(req.body);
    const slug = await uniqueSlug(input.name);
    const { rows } = await pool.query(
      `INSERT INTO products (name, slug, description, category_id, brand, price, original_price, rating, rating_count,
         stock, image_url, images, highlights, is_featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 4.0, 0, $8, $9, $10::jsonb, $11::jsonb, $12) RETURNING id`,
      [
        input.name,
        slug,
        input.description,
        input.categoryId,
        input.brand,
        input.price,
        input.originalPrice,
        input.stock,
        input.imageUrl,
        JSON.stringify(input.images),
        JSON.stringify(input.highlights),
        input.isFeatured,
      ]
    );
    const product = await getProductById(rows[0].id);
    res.status(201).json({ message: 'Product created', product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existingRes = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
    if (!existingRes.rows[0]) return res.status(404).json({ error: 'Product not found' });
    const input = await validateProductInput(req.body, existingRes.rows[0]);
    await pool.query(
      `UPDATE products SET name = $1, description = $2, category_id = $3, brand = $4, price = $5,
         original_price = $6, stock = $7, image_url = $8, images = $9::jsonb, highlights = $10::jsonb,
         is_featured = $11 WHERE id = $12`,
      [
        input.name,
        input.description,
        input.categoryId,
        input.brand,
        input.price,
        input.originalPrice,
        input.stock,
        input.imageUrl,
        JSON.stringify(input.images),
        JSON.stringify(input.highlights),
        input.isFeatured,
        id,
      ]
    );
    const product = await getProductById(id);
    res.json({ message: 'Product updated', product });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const del = await pool.query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);
    if (!del.rows[0]) return res.status(404).json({ error: 'Product not found' });
    res.json({ message: 'Product deleted' });
  } catch (err) {
    next(err);
  }
});

// ---------- Orders ----------
router.get('/orders', async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim().toUpperCase();
    const search = String(req.query.search || '').trim();
    const conds = [];
    const params = [];
    if (status) {
      params.push(status);
      conds.push(`o.order_status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conds.push(`(o.order_number ILIKE ${p} OR o.customer_name ILIKE ${p} OR o.transaction_id ILIKE ${p})`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT o.*, MAX(u.email) AS user_email, ${ITEMS_JSON}
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       ${where}
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT 200`,
      params
    );
    res.json({
      orders: rows.map((r) => {
        const out = orderOut(r);
        out.user_email = r.user_email;
        return out;
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/orders/:id/status', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id, 10);
    const newStatus = String(req.body.order_status || '').trim().toUpperCase();
    if (!ORDER_STATUSES.includes(newStatus)) {
      return res.status(400).json({ error: 'Invalid order status' });
    }

    await client.query('BEGIN');
    const orderRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
    const order = orderRes.rows[0];
    if (!order) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }
    if (order.order_status === newStatus) {
      await client.query('COMMIT');
      return res.json({ message: 'Order status unchanged', order: await getOrderById(id) });
    }
    if (order.order_status === 'CANCELLED' && newStatus !== 'CANCELLED') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Cancelled orders cannot be reopened' });
    }

    if (newStatus === 'CANCELLED') {
      await client.query(
        `UPDATE products p SET stock = p.stock + oi.quantity
         FROM order_items oi WHERE oi.order_id = $1 AND oi.product_id = p.id`,
        [id]
      );
    }

    let paymentStatus = order.payment_status;
    if (newStatus === 'CANCELLED') {
      if (paymentStatus === 'PAID') paymentStatus = 'REFUNDED';
      else if (paymentStatus === 'PENDING') paymentStatus = 'CANCELLED';
    } else if (newStatus === 'DELIVERED' && paymentStatus === 'PENDING') {
      paymentStatus = 'PAID';
    }

    await client.query(
      'UPDATE orders SET order_status = $1, payment_status = $2, updated_at = NOW() WHERE id = $3',
      [newStatus, paymentStatus, id]
    );
    await client.query('COMMIT');

    res.json({ message: `Order status updated to ${newStatus}`, order: await getOrderById(id) });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    next(err);
  } finally {
    client.release();
  }
});

// ---------- Customers ----------
router.get('/customers', async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
             COUNT(o.id)::int AS orders_count,
             COALESCE(SUM(CASE WHEN o.order_status <> 'CANCELLED' THEN o.total_amount ELSE 0 END), 0)::numeric AS total_spent
      FROM users u LEFT JOIN orders o ON o.user_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    res.json({ customers: rows.map((u) => ({ ...u, total_spent: Number(u.total_spent) })) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
