const express = require('express');
const { pool } = require('../db');
const { authRequired } = require('../middleware/auth');
const { productOut, validateCouponRow } = require('../utils');

const router = express.Router();

// ---------- Categories ----------
router.get('/categories', async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT c.id, c.name, c.slug, c.icon, c.sort_order,
             COUNT(p.id)::int AS product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.name ASC
    `);
    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
});

// ---------- Products (search, filter, sort, paginate) ----------
router.get('/products', async (req, res, next) => {
  try {
    const {
      category,
      search,
      sort = 'popular',
      brand,
      min_price,
      max_price,
      rating,
      featured,
      page = 1,
      limit = 12,
    } = req.query;

    const baseConds = [];
    const baseParams = [];
    if (category) {
      baseParams.push(String(category));
      baseConds.push(`c.slug = $${baseParams.length}`);
    }
    if (search && String(search).trim()) {
      baseParams.push(`%${String(search).trim()}%`);
      const p = `$${baseParams.length}`;
      baseConds.push(`(p.name ILIKE ${p} OR p.brand ILIKE ${p} OR p.description ILIKE ${p} OR c.name ILIKE ${p})`);
    }
    if (featured === 'true') baseConds.push('p.is_featured = TRUE');

    const conds = [...baseConds];
    const params = [...baseParams];
    if (brand) {
      params.push(String(brand));
      conds.push(`p.brand = $${params.length}`);
    }
    if (min_price !== undefined && min_price !== '' && !Number.isNaN(Number(min_price))) {
      params.push(Number(min_price));
      conds.push(`p.price >= $${params.length}`);
    }
    if (max_price !== undefined && max_price !== '' && !Number.isNaN(Number(max_price))) {
      params.push(Number(max_price));
      conds.push(`p.price <= $${params.length}`);
    }
    if (rating !== undefined && rating !== '' && !Number.isNaN(Number(rating))) {
      params.push(Number(rating));
      conds.push(`p.rating >= $${params.length}`);
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const baseWhere = baseConds.length ? `WHERE ${baseConds.join(' AND ')}` : '';

    const sortMap = {
      popular: 'p.rating_count DESC, p.rating DESC, p.id ASC',
      price_asc: 'p.price ASC, p.id ASC',
      price_desc: 'p.price DESC, p.id ASC',
      newest: 'p.created_at DESC, p.id DESC',
      rating: 'p.rating DESC, p.rating_count DESC',
      discount: '((p.original_price - p.price) / NULLIF(p.original_price, 0)) DESC, p.rating_count DESC',
    };
    const orderBy = sortMap[String(sort)] || sortMap.popular;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(48, Math.max(1, parseInt(limit, 10) || 12));
    const offset = (pageNum - 1) * limitNum;

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM products p LEFT JOIN categories c ON c.id = p.category_id ${where}`,
      params
    );
    const total = countRes.rows[0].total;

    const listParams = [...params, limitNum, offset];
    const listRes = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       ${where} ORDER BY ${orderBy}
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    const brandRes = await pool.query(
      `SELECT DISTINCT p.brand FROM products p LEFT JOIN categories c ON c.id = p.category_id
       ${baseWhere} ORDER BY p.brand ASC`,
      baseParams
    );
    const priceRes = await pool.query(
      `SELECT COALESCE(MIN(p.price), 0)::numeric AS min, COALESCE(MAX(p.price), 0)::numeric AS max
       FROM products p LEFT JOIN categories c ON c.id = p.category_id ${baseWhere}`,
      baseParams
    );

    res.json({
      products: listRes.rows.map(productOut),
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
      brands: brandRes.rows.map((r) => r.brand),
      priceRange: { min: Number(priceRes.rows[0].min), max: Number(priceRes.rows[0].max) },
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Product detail ----------
router.get('/products/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(404).json({ error: 'Product not found' });

    const prodRes = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = $1`,
      [id]
    );
    if (!prodRes.rows[0]) return res.status(404).json({ error: 'Product not found' });
    const product = productOut(prodRes.rows[0]);

    const reviewsRes = await pool.query(
      `SELECT r.id, r.user_id, r.rating, r.title, r.comment, r.created_at, u.name AS user_name
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1 ORDER BY r.created_at DESC LIMIT 30`,
      [id]
    );

    const breakdownRes = await pool.query(
      `SELECT rating, COUNT(*)::int AS count FROM reviews WHERE product_id = $1 GROUP BY rating`,
      [id]
    );
    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const row of breakdownRes.rows) breakdown[row.rating] = row.count;

    const relatedRes = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.category_id = $1 AND p.id <> $2 ORDER BY p.rating_count DESC LIMIT 4`,
      [product.category_id, id]
    );

    res.json({
      product,
      reviews: reviewsRes.rows,
      rating_breakdown: breakdown,
      related: relatedRes.rows.map(productOut),
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Add / update review ----------
router.post('/products/:id/reviews', authRequired, async (req, res, next) => {
  const productId = parseInt(req.params.id, 10);
  const rating = parseInt(req.body.rating, 10);
  const title = String(req.body.title || '').trim().slice(0, 140);
  const comment = String(req.body.comment || '').trim().slice(0, 2000);

  if (!productId) return res.status(404).json({ error: 'Product not found' });
  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Please select a rating between 1 and 5' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pRes = await client.query('SELECT id, rating, rating_count FROM products WHERE id = $1 FOR UPDATE', [productId]);
    if (!pRes.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Product not found' });
    }
    const product = pRes.rows[0];
    const existing = await client.query(
      'SELECT id, rating FROM reviews WHERE product_id = $1 AND user_id = $2',
      [productId, req.user.id]
    );

    let reviewId;
    let newRating;

    if (existing.rows[0]) {
      const oldRating = existing.rows[0].rating;
      reviewId = existing.rows[0].id;
      await client.query(
        'UPDATE reviews SET rating = $1, title = $2, comment = $3, created_at = NOW() WHERE id = $4',
        [rating, title, comment, reviewId]
      );
      const rc = Math.max(1, product.rating_count);
      newRating = (Number(product.rating) * rc - oldRating + rating) / rc;
      newRating = Math.max(1, Math.min(5, newRating));
    } else {
      const ins = await client.query(
        'INSERT INTO reviews (product_id, user_id, rating, title, comment) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [productId, req.user.id, rating, title, comment]
      );
      reviewId = ins.rows[0].id;
      const rc = Number(product.rating_count) || 0;
      newRating = (Number(product.rating) * rc + rating) / (rc + 1);
      await client.query('UPDATE products SET rating_count = rating_count + 1 WHERE id = $1', [productId]);
    }

    newRating = Math.max(1, Math.min(5, newRating));
    await client.query('UPDATE products SET rating = ROUND($1::numeric, 1) WHERE id = $2', [
      newRating.toFixed(1),
      productId,
    ]);
    await client.query('COMMIT');

    const reviewRes = await pool.query(
      `SELECT r.id, r.user_id, r.rating, r.title, r.comment, r.created_at, u.name AS user_name
       FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.id = $1`,
      [reviewId]
    );
    const updated = await pool.query('SELECT rating, rating_count FROM products WHERE id = $1', [productId]);
    res.status(201).json({
      message: existing.rows[0] ? 'Review updated' : 'Review submitted',
      review: reviewRes.rows[0],
      rating: Number(updated.rows[0].rating),
      rating_count: updated.rows[0].rating_count,
    });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    next(err);
  } finally {
    client.release();
  }
});

// ---------- Coupons ----------
router.get('/coupons', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, code, description, discount_type, discount_value, min_order_value, max_discount
       FROM coupons WHERE is_active = TRUE ORDER BY min_order_value ASC`
    );
    res.json({
      coupons: rows.map((c) => ({
        ...c,
        discount_value: Number(c.discount_value),
        min_order_value: Number(c.min_order_value),
        max_discount: c.max_discount === null ? null : Number(c.max_discount),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/coupons/validate', async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    const subtotal = Number(req.body.subtotal || 0);
    if (!code) return res.status(400).json({ error: 'Please enter a coupon code' });

    const { rows } = await pool.query('SELECT * FROM coupons WHERE UPPER(code) = $1', [code]);
    const check = validateCouponRow(rows[0], subtotal);
    if (!check.valid) return res.status(400).json({ error: check.message });

    res.json({
      valid: true,
      code: rows[0].code,
      discount: check.discount,
      description: rows[0].description,
      message: 'Coupon applied successfully',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
