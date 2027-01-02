const express = require('express');
const { pool } = require('../db');
const { authRequired } = require('../middleware/auth');
const {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  round2,
  httpError,
  orderOut,
  validateCouponRow,
  deliveryFeeFor,
  formatAddress,
} = require('../utils');

const router = express.Router();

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

async function getOrderById(orderId, client = pool) {
  const { rows } = await client.query(
    `SELECT o.*, ${ITEMS_JSON}
     FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1 GROUP BY o.id`,
    [orderId]
  );
  return rows[0] ? orderOut(rows[0]) : null;
}

// ---------- Place order ----------
router.post('/orders', authRequired, async (req, res, next) => {
  const {
    from_cart,
    items: bodyItems,
    address_id,
    customer_name: rawName,
    address: rawAddress,
    phone: rawPhone,
    payment_method,
    payment_detail,
    coupon_code,
  } = req.body;

  const method = String(payment_method || '').trim();
  if (!PAYMENT_METHODS.includes(method)) {
    return res.status(400).json({ error: 'Please select a valid payment method' });
  }
  const detail = String(payment_detail || '').trim();

  // Validate / simulate payment before touching stock
  if (method === 'UPI') {
    if (!/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9._-]{2,}$/.test(detail)) {
      return res.status(400).json({ error: 'Enter a valid UPI ID (example: yourname@ybl)' });
    }
  }
  if (method === 'Credit / Debit Card') {
    const digits = detail.replace(/[\s-]/g, '');
    if (!/^\d{12,19}$/.test(digits)) {
      return res.status(400).json({ error: 'Enter a valid card number (12 to 19 digits)' });
    }
    if (digits.endsWith('0000')) {
      return res.status(402).json({ status: 'FAILED', message: 'Payment declined by bank gateway. Try another card/method.' });
    }
  }
  if (method === 'Net Banking' && !detail) {
    return res.status(400).json({ error: 'Please select your bank' });
  }
  if (method === 'UPI' && detail.toLowerCase() === 'fail@upi') {
    return res.status(402).json({ status: 'FAILED', message: 'Payment declined by bank gateway. Try another UPI ID.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1) Collect requested items
    let requested = [];
    if (from_cart) {
      const cartRes = await client.query(
        'SELECT product_id, quantity FROM cart_items WHERE user_id = $1 ORDER BY id',
        [req.user.id]
      );
      requested = cartRes.rows.map((r) => ({ product_id: r.product_id, quantity: r.quantity }));
      if (!requested.length) throw httpError(400, 'Your cart is empty');
    } else if (Array.isArray(bodyItems) && bodyItems.length) {
      const agg = new Map();
      for (const it of bodyItems.slice(0, 50)) {
        const pid = parseInt(it.product_id, 10);
        const qty = parseInt(it.quantity, 10);
        if (!pid || !qty || qty < 1) continue;
        agg.set(pid, (agg.get(pid) || 0) + qty);
      }
      requested = Array.from(agg, ([product_id, quantity]) => ({ product_id, quantity }));
      if (!requested.length) throw httpError(400, 'No valid items in order');
    } else {
      throw httpError(400, 'Your cart is empty');
    }

    // 2) Resolve address
    let customerName;
    let addressText;
    let phone;
    if (address_id) {
      const addrRes = await client.query('SELECT * FROM addresses WHERE id = $1 AND user_id = $2', [
        parseInt(address_id, 10),
        req.user.id,
      ]);
      const addr = addrRes.rows[0];
      if (!addr) throw httpError(400, 'Selected delivery address was not found');
      customerName = addr.full_name;
      phone = addr.phone;
      addressText = formatAddress(addr);
    } else {
      customerName = String(rawName || '').trim();
      addressText = String(rawAddress || '').trim();
      phone = String(rawPhone || '').trim();
      if (!customerName || !addressText) {
        throw httpError(400, 'Please provide a delivery address');
      }
    }

    // 3) Lock products and validate stock
    const productIds = requested.map((r) => r.product_id);
    const prodRes = await client.query(
      'SELECT * FROM products WHERE id = ANY($1::int[]) FOR UPDATE',
      [productIds]
    );
    const productMap = new Map(prodRes.rows.map((p) => [p.id, p]));

    let subtotal = 0;
    const orderItems = [];
    for (const r of requested) {
      const p = productMap.get(r.product_id);
      if (!p) throw httpError(400, 'One of the products in your order is no longer available');
      if (p.stock < r.quantity) {
        throw httpError(
          400,
          p.stock === 0
            ? `${p.name} is out of stock`
            : `Only ${p.stock} unit(s) of ${p.name} left in stock`
        );
      }
      const lineTotal = round2(Number(p.price) * r.quantity);
      subtotal = round2(subtotal + lineTotal);
      orderItems.push({
        product_id: p.id,
        product_name: p.name,
        product_image: p.image_url,
        price: Number(p.price),
        quantity: r.quantity,
      });
    }

    // 4) Coupon
    let discount = 0;
    let appliedCoupon = null;
    const requestedCoupon = String(coupon_code || '').trim().toUpperCase();
    if (requestedCoupon) {
      const cRes = await client.query('SELECT * FROM coupons WHERE UPPER(code) = $1', [requestedCoupon]);
      const check = validateCouponRow(cRes.rows[0], subtotal);
      if (!check.valid) throw httpError(400, check.message);
      discount = check.discount;
      appliedCoupon = cRes.rows[0].code;
    }

    const deliveryFee = deliveryFeeFor(subtotal - discount);
    const totalAmount = round2(Math.max(0, subtotal - discount) + deliveryFee);
    const paymentStatus = method === 'Cash on Delivery' ? 'PENDING' : 'PAID';
    const transactionId =
      'TXN' +
      Date.now().toString(36).toUpperCase() +
      Math.random().toString(36).slice(2, 8).toUpperCase();
    const orderNumber =
      'CK' +
      Date.now().toString(36).toUpperCase().slice(-6) +
      Math.floor(100 + Math.random() * 900);

    // 5) Create order
    const orderRes = await client.query(
      `INSERT INTO orders (order_number, user_id, customer_name, address, phone, subtotal, discount, delivery_fee,
         total_amount, coupon_code, payment_method, payment_status, order_status, transaction_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'PLACED', $13)
       RETURNING *`,
      [
        orderNumber,
        req.user.id,
        customerName,
        addressText,
        phone || null,
        subtotal,
        discount,
        deliveryFee,
        totalAmount,
        appliedCoupon,
        method,
        paymentStatus,
        transactionId,
      ]
    );
    const orderId = orderRes.rows[0].id;

    // 6) Insert items + decrement stock
    for (const it of orderItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_image, price, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, it.product_id, it.product_name, it.product_image, it.price, it.quantity]
      );
      await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [it.quantity, it.product_id]);
    }

    // 7) Clear cart when ordering from cart
    if (from_cart) {
      await client.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    }

    await client.query('COMMIT');

    const order = await getOrderById(orderId);
    res.status(201).json({
      message:
        paymentStatus === 'PAID'
          ? 'Order placed successfully! Payment received.'
          : 'Order placed successfully! Pay on delivery.',
      order,
    });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    next(err);
  } finally {
    client.release();
  }
});

// ---------- List my orders ----------
router.get('/orders', authRequired, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.*, ${ITEMS_JSON}
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json({ orders: rows.map(orderOut) });
  } catch (err) {
    next(err);
  }
});

// ---------- Order detail ----------
router.get('/orders/:id', authRequired, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(404).json({ error: 'Order not found' });
    const { rows } = await pool.query(
      `SELECT o.*, ${ITEMS_JSON}
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = $1 GROUP BY o.id`,
      [id]
    );
    const order = rows[0];
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have access to this order' });
    }
    res.json({ order: orderOut(order) });
  } catch (err) {
    next(err);
  }
});

// ---------- Cancel order ----------
router.post('/orders/:id/cancel', authRequired, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(404).json({ error: 'Order not found' });

    await client.query('BEGIN');
    const orderRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
    const order = orderRes.rows[0];
    if (!order) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }
    if (order.user_id !== req.user.id && req.user.role !== 'admin') {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You do not have access to this order' });
    }
    if (!['PLACED', 'CONFIRMED', 'PACKED'].includes(order.order_status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `This order cannot be cancelled because it is already ${order.order_status.replace(/_/g, ' ').toLowerCase()}`,
      });
    }

    // Restore stock
    await client.query(
      `UPDATE products p SET stock = p.stock + oi.quantity
       FROM order_items oi WHERE oi.order_id = $1 AND oi.product_id = p.id`,
      [id]
    );

    const nextPaymentStatus =
      order.payment_status === 'PAID'
        ? 'REFUNDED'
        : order.payment_status === 'PENDING'
        ? 'CANCELLED'
        : order.payment_status;

    await client.query(
      `UPDATE orders SET order_status = 'CANCELLED', payment_status = $1, updated_at = NOW() WHERE id = $2`,
      [nextPaymentStatus, id]
    );
    await client.query('COMMIT');

    const updated = await getOrderById(id);
    res.json({ message: 'Order cancelled successfully', order: updated });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
module.exports.ORDER_STATUSES = ORDER_STATUSES;
