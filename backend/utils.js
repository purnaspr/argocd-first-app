const ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
];

const PAYMENT_METHODS = ['UPI', 'Credit / Debit Card', 'Net Banking', 'Cash on Delivery'];
const FREE_DELIVERY_ABOVE = 499;
const DELIVERY_FEE = 49;

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200) || 'item';
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function productOut(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category_id: row.category_id,
    category: row.category_name || row.category || null,
    category_slug: row.category_slug || null,
    brand: row.brand,
    price: Number(row.price),
    original_price: Number(row.original_price),
    rating: Number(row.rating),
    rating_count: row.rating_count,
    stock: row.stock,
    image_url: row.image_url,
    images: Array.isArray(row.images) ? row.images : [],
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    is_featured: row.is_featured,
    created_at: row.created_at,
  };
}

function orderOut(row) {
  if (!row) return null;
  return {
    id: row.id,
    order_number: row.order_number,
    user_id: row.user_id,
    customer_name: row.customer_name,
    address: row.address,
    phone: row.phone,
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    delivery_fee: Number(row.delivery_fee),
    total_amount: Number(row.total_amount),
    coupon_code: row.coupon_code,
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    order_status: row.order_status,
    transaction_id: row.transaction_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: Array.isArray(row.items)
      ? row.items.map((it) => ({
          ...it,
          price: Number(it.price),
        }))
      : [],
  };
}

function calculateCouponDiscount(coupon, subtotal) {
  if (!coupon) return 0;
  const orderValue = Number(subtotal);
  if (orderValue < Number(coupon.min_order_value)) return 0;
  let discount = 0;
  if (coupon.discount_type === 'percent') {
    discount = (orderValue * Number(coupon.discount_value)) / 100;
  } else {
    discount = Number(coupon.discount_value);
  }
  if (coupon.max_discount !== null && coupon.max_discount !== undefined) {
    discount = Math.min(discount, Number(coupon.max_discount));
  }
  return round2(Math.min(discount, orderValue));
}

function validateCouponRow(coupon, subtotal) {
  if (!coupon || !coupon.is_active) {
    return { valid: false, message: 'Invalid coupon code' };
  }
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return { valid: false, message: 'This coupon has expired' };
  }
  if (Number(subtotal) < Number(coupon.min_order_value)) {
    return {
      valid: false,
      message: `Add items worth ₹${Number(coupon.min_order_value).toLocaleString('en-IN')} more to use ${coupon.code}`,
    };
  }
  return { valid: true, discount: calculateCouponDiscount(coupon, subtotal), message: 'Coupon applied' };
}

function deliveryFeeFor(amountAfterDiscount) {
  return Number(amountAfterDiscount) >= FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE;
}

function formatAddress(addr) {
  return [addr.line1, addr.line2, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
}

module.exports = {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  FREE_DELIVERY_ABOVE,
  DELIVERY_FEE,
  round2,
  slugify,
  httpError,
  productOut,
  orderOut,
  calculateCouponDiscount,
  validateCouponRow,
  deliveryFeeFor,
  formatAddress,
};
