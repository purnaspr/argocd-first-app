const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const APP_VERSION = process.env.APP_VERSION || 'v1.0.0';
let isHealthy = true;

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres123',
  database: process.env.DB_NAME || 'cloudkart',
  port: process.env.DB_PORT || 5432,
});

// Retry DB Init until Postgres is completely ready
async function initDB(retries = 10) {
  while (retries > 0) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
          id SERIAL PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          category VARCHAR(50) NOT NULL,
          price NUMERIC(10, 2) NOT NULL,
          original_price NUMERIC(10, 2) NOT NULL,
          rating VARCHAR(10) NOT NULL,
          image_url TEXT NOT NULL,
          stock INT NOT NULL
        );
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS orders (
          id SERIAL PRIMARY KEY,
          customer_name VARCHAR(100),
          address TEXT,
          items_summary TEXT,
          total_amount NUMERIC(10, 2),
          payment_method VARCHAR(50),
          payment_status VARCHAR(50),
          transaction_id VARCHAR(100),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const { rows } = await pool.query('SELECT COUNT(*) FROM products');
      if (parseInt(rows[0].count) === 0) {
        await pool.query(`
          INSERT INTO products (name, category, price, original_price, rating, image_url, stock) VALUES
          ('iPhone 16 Pro (Natural Titanium, 256 GB)', 'Mobiles', 119900, 129900, '4.8 ★', 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=400', 15),
          ('Samsung Galaxy S24 Ultra 5G (Titanium Gray)', 'Mobiles', 109999, 134999, '4.7 ★', 'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?w=400', 20),
          ('Nothing Phone (2a) Plus (Black, 128 GB)', 'Mobiles', 24999, 29999, '4.5 ★', 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=400', 40),
          ('Men Slim Fit Casual Cotton Shirt', 'Fashion', 899, 1999, '4.3 ★', 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=400', 60),
          ('Women Floral Print Anarkali Kurta Set', 'Fashion', 1299, 2999, '4.6 ★', 'https://images.unsplash.com/photo-1583391733956-6c78276477e2?w=400', 45),
          ('Nike Air Max Running Sneakers', 'Fashion', 4499, 7999, '4.5 ★', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400', 25),
          ('Sony WH-1000XM5 ANC Wireless Headphones', 'Electronics', 26990, 34990, '4.8 ★', 'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=400', 18),
          ('Apple MacBook Air M3 (16GB RAM, 512GB SSD)', 'Electronics', 114900, 134900, '4.9 ★', 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=400', 10),
          ('Samsung 55-inch 4K Ultra HD Smart QLED TV', 'Electronics', 54999, 79999, '4.6 ★', 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=400', 12);
        `);
        console.log('✅ Flipkart catalog seeded successfully!');
      }
      break;
    } catch (err) {
      console.log(`⏳ Waiting for PostgreSQL... (${retries} retries left)`);
      retries--;
      await new Promise(res => setTimeout(res, 3000));
    }
  }
}

// --- DEVOPS ENDPOINTS ---
app.get('/api/health', async (req, res) => {
  if (!isHealthy) return res.status(500).json({ status: 'UNHEALTHY', version: APP_VERSION });
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'UP', db: 'CONNECTED', version: APP_VERSION });
  } catch (err) {
    res.status(503).json({ status: 'DOWN', db: 'DISCONNECTED', error: err.message });
  }
});

app.post('/api/simulate-failure', (req, res) => {
  isHealthy = false;
  res.json({ message: 'Health set to UNHEALTHY for rollback testing.' });
});

// --- STORE ENDPOINTS ---
app.get('/api/products', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
    res.json({ version: APP_VERSION, products: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/checkout', async (req, res) => {
  const { customer_name, address, items_summary, amount, payment_method, payment_detail } = req.body;

  if (!customer_name || !amount) {
    return res.status(400).json({ error: 'Customer name and amount required' });
  }

  // Simulate payment failure if card ends with 0000 or UPI is fail@upi
  if ((payment_detail && payment_detail.endsWith('0000')) || payment_detail === 'fail@upi') {
    return res.status(402).json({ status: 'FAILED', message: 'Payment Declined by Bank Gateway' });
  }

  const txnId = 'FLPK_' + Math.random().toString(36).substring(2, 10).toUpperCase();

  try {
    const result = await pool.query(
      `INSERT INTO orders (customer_name, address, items_summary, total_amount, payment_method, payment_status, transaction_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [customer_name, address || 'Hyderabad, India', items_summary, amount, payment_method, 'PAID', txnId]
    );
    res.status(201).json({ message: 'Order Confirmed!', order: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 15');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`CloudKart Store Backend (${APP_VERSION}) running on port ${PORT}`);
  initDB();
});