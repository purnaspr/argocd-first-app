# CloudKart — Full-Stack E-Commerce Store 🛒

A production-style e-commerce application (Flipkart/Amazon inspired) built with **Node.js + Express + PostgreSQL** on the backend and a **vanilla JavaScript SPA** on the frontend. Every piece of data — users, products, cart, wishlist, addresses, orders, reviews and coupons — is persisted in PostgreSQL.

The project is fully containerised and ships with **Docker Compose**, a complete **Helm chart** and probes/health endpoints so it can be deployed with **Kubernetes + Argo CD**.

---

## ✨ Features

### Storefront
- Flipkart-inspired responsive UI (home, category & search listing, product details, cart, checkout, orders, wishlist, account)
- Home page: auto-rotating hero carousel, category tiles, promo cards, **Deals of the Day** with live countdown, Featured Picks, New Arrivals and Top Rated sections
- Product listing with **category, brand, price range, rating, featured filters**, sorting (price, discount, rating, newest, popularity) and pagination
- Product detail page: image gallery, offers, highlights, stock status, quantity stepper, pincode delivery check, rating breakdown, customer reviews (add/update), related products
- **Guest cart** stored in `localStorage` and automatically merged into the user's DB cart after login
- Wishlist, multiple saved addresses with default address, order tracking timeline, order cancellation (restores stock, marks refunds)
- Secure JWT authentication (login / register), profile editing
- Status-filled toast notifications, confirmation modals, loading skeletons and empty states

### Checkout & Orders
- Saved address selection or add-new-address at checkout
- Payment methods: **UPI, Credit / Debit Card, Net Banking, Cash on Delivery**
- Server-side price calculation, stock validation and decrement inside a DB transaction
- Coupons: `WELCOME10` (10% off up to ₹150, min ₹499), `FLAT500` (flat ₹500 off, min ₹4,999), `MEGA20` (20% off up to ₹2,000, min ₹2,999)
- Free delivery above ₹499, otherwise ₹49
- Demo payment gateway simulation:
  - Cards ending in `0000` are declined (HTTP 402)
  - UPI ID `fail@upi` is declined (HTTP 402)
  - Any other valid card/UPI/bank succeeds
  - Cash on Delivery keeps payment status `PENDING`

### Admin Dashboard (`#/admin`, admin users only)
- **Overview**: revenue, orders, products, customers stats; 7-day sales chart; orders by status; top-selling products; low-stock alerts; recent orders
- **Products**: search, add, edit, delete (full CRUD)
- **Orders**: filter by status/search, view details, update order status (stock restored on cancellation)
- **Customers**: order count and total spend per customer

### DevOps
- Health endpoints: `GET /api/health` (DB + schema readiness), `GET /api/live` (liveness), `POST /api/simulate-failure`, `POST /api/simulate-recovery`
- `APP_VERSION` env variable used for rollout demos
- Docker Compose with Postgres healthcheck, backend healthcheck and automatic schema/seed on first start
- Complete Helm chart: backend/frontend Deployments + Services, PostgreSQL StatefulSet with PVC + Service, ConfigMap, Secret, readiness/liveness probes
- Nginx serves the SPA and proxies `/api/` to the `backend:5000` service (works in both Compose and Kubernetes)

---

## 🏗️ Architecture

```
Browser (SPA)
   │
   ▼
frontend (nginx :80)  ── /api/* ──►  backend (Node/Express :5000)  ──►  postgres (:5432)
   static HTML/CSS/JS                  JWT auth + REST API              persistent volume
```

| Component | Tech | Port |
|-----------|------|------|
| `frontend` | nginx + vanilla JS SPA | 80 (host 8080 in Compose) |
| `backend` | Node 18, Express, pg, JWT, bcrypt | 5000 |
| `postgres` | PostgreSQL 15 | 5432 |

---

## 🔑 Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@cloudkart.com` | `Admin@123` |
| Customer | `demo@cloudkart.com` | `Demo@123` |
| Customer | `priya@example.com` | `Priya@123` |
| Customer | `arjun@example.com` | `Arjun@123` |

> On the login page, the **Customer Demo** and **Admin Demo** buttons log you in instantly.

Seed data includes **8 categories**, **64 products**, **4 users**, **3 coupons**, reviews, demo addresses and 3 sample orders (`CK100001`, `CK100002`, `CK100003`).

---

## 🚀 Run with Docker Compose

```bash
docker compose up -d --build
```

- Storefront: http://localhost:8080
- Backend API: http://localhost:5000/api
- Health check: http://localhost:5000/api/health

If ports `8080` / `5000` are already in use, override them:

```bash
FRONTEND_PORT=18080 BACKEND_PORT=15000 docker compose up -d --build
```

On PowerShell:

```powershell
$env:FRONTEND_PORT='18080'; $env:BACKEND_PORT='15000'; docker compose up -d --build
```

Useful commands:

```bash
docker compose logs -f backend      # view API logs (schema + seed status)
docker compose down                 # stop (keeps database volume)
docker compose down -v              # stop and delete database volume (fresh re-seed next start)
```

### Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `POSTGRES_USER` | `postgres` | Postgres user |
| `POSTGRES_PASSWORD` | `postgres123` | Postgres password |
| `POSTGRES_DB` | `cloudkart` | Database name |
| `JWT_SECRET` | `cloudkart-super-secret-jwt-key` | JWT signing secret |
| `APP_VERSION` | `v2.0.0` | Version shown in health endpoints |
| `BACKEND_PORT` | `5000` | Host port for backend |
| `FRONTEND_PORT` | `8080` | Host port for frontend |

The backend automatically creates the schema and seeds data on startup (idempotent) and keeps retrying until PostgreSQL is ready.

---

## ☸️ Deploy to Kubernetes with Helm

Build the images and make them available to your cluster (example for **kind**):

```bash
docker compose build
kind load docker-image cloudkart-app-backend:latest cloudkart-app-frontend:latest --name kind
```

Install / upgrade the chart:

```bash
helm upgrade --install cloudkart ./helm --namespace default
kubectl rollout status deploy/backend-deployment
kubectl rollout status deploy/frontend-deployment
kubectl get pods,svc,pvc
```

Access the app:

```bash
kubectl port-forward svc/frontend 8080:80
# open http://localhost:8080
```

Chart values are in `helm/values.yaml` (image repos/tags, replicas, resources, Postgres storage, JWT secret). To use a custom database password or secret:

```bash
helm upgrade --install cloudkart ./helm \
  --set postgres.password='change-me' \
  --set backend.jwtSecret='change-me-too'
```

### Argo CD (GitOps)

Point an Argo CD Application at this repository with path `helm`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: cloudkart
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/purnaspr/argocd-first-app.git
    targetRevision: main
    path: helm
  destination:
    server: https://kubernetes.default.svc
    namespace: default
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

Rollout/rollback demo helpers:
- `POST /api/simulate-failure` makes liveness/readiness fail, Kubernetes restarts the backend pod.
- `POST /api/simulate-recovery` restores healthy state.
- Changing `backend.env.APP_VERSION` changes a pod template annotation, triggering a rollout for Argo CD sync/rollback demos.

---

## 💻 Local Development (without Docker for the app)

Requirements: Node.js 18+, PostgreSQL 15+.

```bash
# 1) Start PostgreSQL and create a database named cloudkart
# 2) Run the backend
cd backend
npm install
DB_HOST=localhost DB_USER=postgres DB_PASSWORD=postgres123 DB_NAME=cloudkart JWT_SECRET=devsecret npm start

# 3) Serve the frontend (any static server) and proxy /api -> http://localhost:5000
#    or simply build the Docker image: docker compose up -d --build
```

---

## 📡 API Overview

Base URL: `/api`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api` | – | API info |
| GET | `/api/health` | – | Readiness/health (DB + schema) |
| GET | `/api/live` | – | Liveness |
| POST | `/api/simulate-failure` / `/api/simulate-recovery` | – | Demo health toggles |
| POST | `/api/auth/register` | – | Create account |
| POST | `/api/auth/login` | – | Login, returns JWT |
| GET / PUT | `/api/auth/me` | User | Get / update profile |
| GET | `/api/categories` | – | Categories with product counts |
| GET | `/api/products` | – | List with `category, search, brand, min_price, max_price, rating, featured, sort, page, limit` |
| GET | `/api/products/:id` | – | Product, reviews, rating breakdown, related |
| POST | `/api/products/:id/reviews` | User | Add / update review |
| GET | `/api/coupons` | – | Active coupons |
| POST | `/api/coupons/validate` | – | Validate coupon against subtotal |
| GET / DELETE | `/api/cart` | User | Get / clear cart |
| POST | `/api/cart/items` | User | Add product to cart |
| PUT / DELETE | `/api/cart/items/:id` | User | Update quantity / remove item |
| POST | `/api/cart/merge` | User | Merge guest cart after login |
| GET / POST | `/api/wishlist` | User | List / add to wishlist |
| DELETE | `/api/wishlist/:productId` | User | Remove from wishlist |
| GET / POST | `/api/addresses` | User | List / add addresses |
| PUT / DELETE | `/api/addresses/:id` | User | Update / delete address |
| POST | `/api/orders` | User | Place order (from cart) |
| GET | `/api/orders` | User | My orders |
| GET | `/api/orders/:id` | User/Admin | Order detail |
| POST | `/api/orders/:id/cancel` | User/Admin | Cancel eligible order |
| GET | `/api/admin/stats` | Admin | Dashboard statistics |
| GET / POST | `/api/admin/products` | Admin | List / create products |
| PUT / DELETE | `/api/admin/products/:id` | Admin | Update / delete product |
| GET | `/api/admin/orders` | Admin | List all orders (filter by status/search) |
| PUT | `/api/admin/orders/:id/status` | Admin | Update order status |
| GET | `/api/admin/customers` | Admin | List customers with totals |

---

## 📁 Project Structure

```
├── backend/
│   ├── server.js            # Express app, health endpoints, startup & DB init retry
│   ├── db.js                # PostgreSQL pool
│   ├── schema.sql           # Database schema
│   ├── seed.js              # Schema migration + idempotent seed data
│   ├── utils.js             # Shared helpers (pricing, coupons, serializers)
│   ├── middleware/auth.js   # JWT auth & admin guard
│   ├── routes/              # auth, catalog, cart, orders, admin
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── index.html           # App shell (header, footer, toast/modal roots)
│   ├── css/styles.css       # Complete responsive theme
│   ├── js/
│   │   ├── core.js          # State, API client, helpers, header/cart/wishlist sync
│   │   ├── home.js          # Home page & hero slider
│   │   ├── catalog.js       # Product listing & product detail
│   │   ├── cart.js          # Cart page (user + guest) & address modal
│   │   ├── checkout.js      # Checkout & payment simulation UI
│   │   ├── orders.js        # Orders, order detail & wishlist
│   │   ├── auth.js          # Login/Register & account
│   │   ├── admin.js         # Admin dashboard tabs
│   │   └── app.js           # Hash router & global handlers
│   ├── nginx.conf           # SPA fallback + /api proxy to backend:5000
│   └── Dockerfile
├── helm/                    # Complete Helm chart (Chart.yaml, values.yaml, templates/)
├── docker-compose.yaml
└── terraform/               # (existing) infrastructure configs
```

---

## 🧪 Quick Test Flow

1. Open the store → add a product to cart as a guest (cart count updates in header).
2. Login with the **Customer Demo** button → guest cart is merged automatically.
3. Open cart → apply `WELCOME10` → click **Place Order**.
4. On checkout: select/add an address, pick **UPI** and enter `demo@okaxis` → **Place Order**.
   - Try `fail@upi` first to see the simulated payment failure.
5. View the order confirmation with tracking timeline; cancel it from order details to see stock restored.
6. Login with the **Admin Demo** button → open **Admin** in the header to manage products, orders and customers.
