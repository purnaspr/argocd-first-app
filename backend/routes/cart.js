const express = require('express');
const { pool } = require('../db');
const { authRequired } = require('../middleware/auth');
const { round2, deliveryFeeFor, productOut } = require('../utils');

const router = express.Router();

// ---------- Cart helpers ----------
async function getCartPayload(userId) {
  const { rows } = await pool.query(
    `SELECT ci.id AS cart_item_id, ci.quantity, p.*, c.name AS category_name, c.slug AS category_slug
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE ci.user_id = $1
     ORDER BY ci.created_at DESC, ci.id DESC`,
    [userId]
  );

  const items = rows.map((r) => {
    const p = productOut(r);
    return {
      cart_item_id: r.cart_item_id,
      product_id: p.id,
      quantity: r.quantity,
      name: p.name,
      brand: p.brand,
      price: p.price,
      original_price: p.original_price,
      image_url: p.image_url,
      stock: p.stock,
      rating: p.rating,
      category: p.category,
    };
  });

  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = round2(items.reduce((sum, i) => sum + i.price * i.quantity, 0));
  const mrpTotal = round2(items.reduce((sum, i) => sum + i.original_price * i.quantity, 0));
  const discount = round2(mrpTotal - subtotal);
  const delivery_fee = subtotal === 0 ? 0 : deliveryFeeFor(subtotal);

  return {
    items,
    summary: {
      count,
      subtotal,
      mrp_total: mrpTotal,
      discount,
      delivery_fee,
      total: round2(subtotal + delivery_fee),
      free_delivery_above: 499,
    },
  };
}

router.get('/cart', authRequired, async (req, res, next) => {
  try {
    res.json(await getCartPayload(req.user.id));
  } catch (err) {
    next(err);
  }
});

router.post('/cart/items', authRequired, async (req, res, next) => {
  try {
    const productId = parseInt(req.body.product_id, 10);
    const addQty = Math.max(1, parseInt(req.body.quantity, 10) || 1);
    if (!productId) return res.status(400).json({ error: 'Invalid product' });

    const pRes = await pool.query('SELECT id, name, stock FROM products WHERE id = $1', [productId]);
    const product = pRes.rows[0];
    if (!product) return res.status(404).json({ error: 'Product not found' });
    if (product.stock <= 0) return res.status(400).json({ error: 'This product is currently out of stock' });

    const existing = await pool.query(
      'SELECT id, quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
      [req.user.id, productId]
    );

    if (existing.rows[0]) {
      if (existing.rows[0].quantity >= product.stock) {
        return res.status(400).json({ error: `Only ${product.stock} unit(s) of this product available in stock` });
      }
      const newQty = Math.min(product.stock, existing.rows[0].quantity + addQty);
      await pool.query('UPDATE cart_items SET quantity = $1 WHERE id = $2', [newQty, existing.rows[0].id]);
    } else {
      await pool.query('INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)', [
        req.user.id,
        productId,
        Math.min(addQty, product.stock),
      ]);
    }

    const payload = await getCartPayload(req.user.id);
    res.status(201).json({ message: 'Added to cart', ...payload });
  } catch (err) {
    next(err);
  }
});

router.put('/cart/items/:id', authRequired, async (req, res, next) => {
  try {
    const itemId = parseInt(req.params.id, 10);
    const quantity = parseInt(req.body.quantity, 10);
    if (!itemId) return res.status(404).json({ error: 'Cart item not found' });
    if (!quantity || quantity < 1) return res.status(400).json({ error: 'Quantity must be at least 1' });

    const itemRes = await pool.query(
      `SELECT ci.id, ci.quantity, p.name, p.stock
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.id = $1 AND ci.user_id = $2`,
      [itemId, req.user.id]
    );
    const item = itemRes.rows[0];
    if (!item) return res.status(404).json({ error: 'Cart item not found' });
    if (quantity > item.stock) {
      return res.status(400).json({ error: `Only ${item.stock} unit(s) of ${item.name} available in stock` });
    }
    await pool.query('UPDATE cart_items SET quantity = $1 WHERE id = $2', [quantity, itemId]);
    res.json(await getCartPayload(req.user.id));
  } catch (err) {
    next(err);
  }
});

router.delete('/cart/items/:id', authRequired, async (req, res, next) => {
  try {
    const itemId = parseInt(req.params.id, 10);
    const del = await pool.query('DELETE FROM cart_items WHERE id = $1 AND user_id = $2 RETURNING id', [
      itemId,
      req.user.id,
    ]);
    if (!del.rows[0]) return res.status(404).json({ error: 'Cart item not found' });
    res.json({ message: 'Removed from cart', ...(await getCartPayload(req.user.id)) });
  } catch (err) {
    next(err);
  }
});

router.delete('/cart', authRequired, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'Cart cleared', ...(await getCartPayload(req.user.id)) });
  } catch (err) {
    next(err);
  }
});

// Merge guest cart (localStorage) into the logged-in user's DB cart
router.post('/cart/merge', authRequired, async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 100) : [];
    for (const it of items) {
      const productId = parseInt(it.product_id, 10);
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      if (!productId) continue;
      const pRes = await pool.query('SELECT id, stock FROM products WHERE id = $1', [productId]);
      const product = pRes.rows[0];
      if (!product || product.stock <= 0) continue;
      const existing = await pool.query(
        'SELECT id, quantity FROM cart_items WHERE user_id = $1 AND product_id = $2',
        [req.user.id, productId]
      );
      if (existing.rows[0]) {
        const newQty = Math.min(product.stock, existing.rows[0].quantity + qty);
        await pool.query('UPDATE cart_items SET quantity = $1 WHERE id = $2', [newQty, existing.rows[0].id]);
      } else {
        await pool.query('INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)', [
          req.user.id,
          productId,
          Math.min(qty, product.stock),
        ]);
      }
    }
    res.json(await getCartPayload(req.user.id));
  } catch (err) {
    next(err);
  }
});

// ---------- Wishlist ----------
router.get('/wishlist', authRequired, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM wishlist w
       JOIN products p ON p.id = w.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE w.user_id = $1
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );
    res.json({ products: rows.map(productOut) });
  } catch (err) {
    next(err);
  }
});

router.post('/wishlist', authRequired, async (req, res, next) => {
  try {
    const productId = parseInt(req.body.product_id, 10);
    if (!productId) return res.status(400).json({ error: 'Invalid product' });
    const pRes = await pool.query('SELECT id FROM products WHERE id = $1', [productId]);
    if (!pRes.rows[0]) return res.status(404).json({ error: 'Product not found' });
    await pool.query(
      'INSERT INTO wishlist (user_id, product_id) VALUES ($1, $2) ON CONFLICT (user_id, product_id) DO NOTHING',
      [req.user.id, productId]
    );
    res.status(201).json({ message: 'Added to wishlist' });
  } catch (err) {
    next(err);
  }
});

router.delete('/wishlist/:productId', authRequired, async (req, res, next) => {
  try {
    const productId = parseInt(req.params.productId, 10);
    await pool.query('DELETE FROM wishlist WHERE user_id = $1 AND product_id = $2', [req.user.id, productId]);
    res.json({ message: 'Removed from wishlist' });
  } catch (err) {
    next(err);
  }
});

// ---------- Addresses ----------
function validateAddress(body) {
  const fields = {
    full_name: String(body.full_name || '').trim(),
    phone: String(body.phone || '').trim(),
    line1: String(body.line1 || '').trim(),
    line2: String(body.line2 || '').trim(),
    city: String(body.city || '').trim(),
    state: String(body.state || '').trim(),
    pincode: String(body.pincode || '').trim(),
    address_type: ['Home', 'Work', 'Other'].includes(body.address_type) ? body.address_type : 'Home',
  };
  if (!fields.full_name || fields.full_name.length < 2) return { error: 'Please enter the full name' };
  if (!/^[0-9+\-\s]{10,15}$/.test(fields.phone)) return { error: 'Please enter a valid 10-digit phone number' };
  if (!fields.line1) return { error: 'Please enter the house / street address' };
  if (!fields.city) return { error: 'Please enter the city' };
  if (!fields.state) return { error: 'Please enter the state' };
  if (!/^\d{6}$/.test(fields.pincode)) return { error: 'Please enter a valid 6-digit pincode' };
  return { fields };
}

router.get('/addresses', authRequired, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, id DESC',
      [req.user.id]
    );
    res.json({ addresses: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/addresses', authRequired, async (req, res, next) => {
  try {
    const { fields, error } = validateAddress(req.body);
    if (error) return res.status(400).json({ error });

    const countRes = await pool.query('SELECT COUNT(*)::int AS count FROM addresses WHERE user_id = $1', [req.user.id]);
    const makeDefault = req.body.is_default === true || countRes.rows[0].count === 0;
    if (makeDefault) {
      await pool.query('UPDATE addresses SET is_default = FALSE WHERE user_id = $1', [req.user.id]);
    }
    const { rows } = await pool.query(
      `INSERT INTO addresses (user_id, full_name, phone, line1, line2, city, state, pincode, address_type, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        req.user.id,
        fields.full_name,
        fields.phone,
        fields.line1,
        fields.line2 || null,
        fields.city,
        fields.state,
        fields.pincode,
        fields.address_type,
        makeDefault,
      ]
    );
    res.status(201).json({ message: 'Address saved', address: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/addresses/:id', authRequired, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await pool.query('SELECT id FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Address not found' });

    const { fields, error } = validateAddress(req.body);
    if (error) return res.status(400).json({ error });

    const makeDefault = req.body.is_default === true;
    if (makeDefault) {
      await pool.query('UPDATE addresses SET is_default = FALSE WHERE user_id = $1', [req.user.id]);
    }
    const { rows } = await pool.query(
      `UPDATE addresses SET full_name = $1, phone = $2, line1 = $3, line2 = $4, city = $5, state = $6,
         pincode = $7, address_type = $8,
         is_default = CASE WHEN $9 THEN TRUE ELSE is_default END
       WHERE id = $10 AND user_id = $11 RETURNING *`,
      [
        fields.full_name,
        fields.phone,
        fields.line1,
        fields.line2 || null,
        fields.city,
        fields.state,
        fields.pincode,
        fields.address_type,
        makeDefault,
        id,
        req.user.id,
      ]
    );
    res.json({ message: 'Address updated', address: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/addresses/:id', authRequired, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const del = await pool.query(
      'DELETE FROM addresses WHERE id = $1 AND user_id = $2 RETURNING id, is_default',
      [id, req.user.id]
    );
    if (!del.rows[0]) return res.status(404).json({ error: 'Address not found' });
    if (del.rows[0].is_default) {
      const next = await pool.query(
        'UPDATE addresses SET is_default = TRUE WHERE id = (SELECT id FROM addresses WHERE user_id = $1 ORDER BY id DESC LIMIT 1) RETURNING id',
        [req.user.id]
      );
      if (!next.rows[0]) {
        // no addresses left
      }
    }
    res.json({ message: 'Address deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
