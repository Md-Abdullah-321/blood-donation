# Blood Donation Platform

Full-stack MVP for blood request coordination with donor matching, i18n (English/Bangla), and Docker-first development.

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 18, Vite, Tailwind CSS, React Router, react-i18next, GSAP |
| Backend | Node.js, Express, express-validator |
| Database | PostgreSQL |
| Auth | JWT (jsonwebtoken + bcryptjs) |
| Notification | Nodemailer (SMTP) + in-app notifications |
| Dev Runtime | Docker Compose |

## Key Features

- Bangla + English UI with `react-i18next`.
- Responsive SaaS-style interface with:
  - modern navbar,
  - animated request cards,
  - action modals,
  - notification panel.
- Color-coded blood group badges.
- Donor matching on new request:
  - same blood group,
  - not donated in last 3 months.
- Email + in-app notifications for matched donors.
- Duplicate donor notifications prevented per request (`request_notifications` table).
- Donation reminder flow every 90 days (scheduler + in-app/email).
- Emergency request prioritization (`ORDER BY is_emergency DESC`).
- Admin moderation (flagged requests, user ban/unban, platform stats).

---

## Project Structure

```text
blood-donation/
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   ├── db/
│   │   │   ├── pool.js
│   │   │   └── schema.sql
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── emailService.js
│   │   │   └── reminderService.js
│   │   └── index.js
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/shared/
│   │   │   ├── Navbar.jsx
│   │   │   ├── NotificationPanel.jsx
│   │   │   ├── LanguageSwitcher.jsx
│   │   │   └── UI.jsx
│   │   ├── i18n/
│   │   │   ├── index.js
│   │   │   └── locales/
│   │   │      ├── en.json
│   │   │      └── bn.json
│   │   ├── pages/
│   │   ├── context/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── .env.docker.example
```

---

## One-Command Docker Setup

### 1) Prepare env file

```bash
cp .env.docker.example .env
```

Edit SMTP credentials and JWT secret as needed.

### 2) Start full stack

```bash
docker compose up --build
```

### 3) Services

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`
- Postgres: `localhost:5432`

If port `5432` is already used on your machine, change:

```env
POSTGRES_PORT=5433
```

in `.env`, then run `docker compose up --build` again.

---

## Database Auto Initialization

The Postgres service mounts:

- `./backend/src/db/schema.sql` -> `/docker-entrypoint-initdb.d/01-schema.sql`

On first container initialization (empty data volume), Postgres automatically executes this SQL file.

- Data persists in Docker volume: `postgres_data`.
- Schema is not re-run on every restart.
- To fully reset DB:

```bash
docker compose down -v
docker compose up --build
```

---

## i18n (English/Bangla)

- i18n config: `frontend/src/i18n/index.js`
- Locale files:
  - `frontend/src/i18n/locales/en.json`
  - `frontend/src/i18n/locales/bn.json`
- Language switcher component: `frontend/src/components/shared/LanguageSwitcher.jsx`

Language selection is persisted in local storage using key:

- `bdp_lang`

---

## Backend Notification Logic

### New Request Matching

When a request is created:

1. Backend selects eligible donors where:
   - `blood_group` matches request.
   - `is_banned = false`.
   - `last_donation_date` is null or older than 3 months.
2. Inserts rows into `request_notifications` with unique `(request_id, donor_id)`.
3. Sends email to inserted donors only.
4. Inserts in-app notifications for inserted donors only.

This guarantees no repeated donor notification for the same request.

### Donation Reminders

`reminderService` runs on an interval and sends reminders to donors:

- whose `last_donation_date <= CURRENT_DATE - INTERVAL '90 days'`,
- and who have not received a reminder in the last 90 days.

Config:

```env
ENABLE_DONATION_REMINDERS=true
DONATION_REMINDER_INTERVAL_HOURS=24
```

---

## Main API Endpoints

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `PUT /api/auth/profile`
- `GET /api/auth/notifications`
- `PUT /api/auth/notifications/read`

### Requests

- `GET /api/requests`
- `GET /api/requests/my`
- `GET /api/requests/:id`
- `POST /api/requests`
- `POST /api/requests/:id/apply`
- `POST /api/requests/:id/report`

### Admin

- `GET /api/admin/stats`
- `GET /api/admin/requests?status=review`
- `PUT /api/admin/requests/:id/action`
- `GET /api/admin/users`
- `PUT /api/admin/users/:id/ban`
- `GET /api/admin/reports`

---

## Local Non-Docker Run

### Backend

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

---

## Notes

- Optional real-time push (Socket.io/Firebase) can be added on top of current notification model.
- Current frontend consumes existing REST APIs and uses polling-style fetch for notifications.
