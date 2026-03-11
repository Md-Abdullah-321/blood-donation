const pool = require('./pool');

async function ensureSchemaCompat() {
  await pool.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
  await pool.query(`
    CREATE OR REPLACE FUNCTION update_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = NOW();
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `);

  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS last_donation_date DATE
  `);
  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_removed BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ
  `);
  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS removed_reason TEXT
  `);
  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS removed_by UUID
  `);
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'users_removed_by_fkey'
      ) THEN
        ALTER TABLE users
        ADD CONSTRAINT users_removed_by_fkey
        FOREIGN KEY (removed_by) REFERENCES users(id);
      END IF;
    END $$;
  `);

  await pool.query(`
    ALTER TABLE blood_requests
    ADD COLUMN IF NOT EXISTS deleted_by_admin BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await pool.query(`
    ALTER TABLE blood_requests
    ADD COLUMN IF NOT EXISTS admin_delete_reason TEXT
  `);
  await pool.query(`
    ALTER TABLE blood_requests
    ADD COLUMN IF NOT EXISTS admin_deleted_at TIMESTAMPTZ
  `);
  await pool.query(`
    ALTER TABLE blood_requests
    ADD COLUMN IF NOT EXISTS deleted_by_user BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await pool.query(`
    ALTER TABLE blood_requests
    ADD COLUMN IF NOT EXISTS user_deleted_at TIMESTAMPTZ
  `);

  await pool.query(`
    ALTER TABLE donation_applications
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ
  `);

  await pool.query(`
    ALTER TABLE reports
    ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE
  `);
  await pool.query(`
    ALTER TABLE reports
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ
  `);
  await pool.query(`
    ALTER TABLE reports
    ADD COLUMN IF NOT EXISTS deleted_by UUID
  `);
  await pool.query(`
    ALTER TABLE reports
    ADD COLUMN IF NOT EXISTS admin_delete_reason TEXT
  `);
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'reports_deleted_by_fkey'
      ) THEN
        ALTER TABLE reports
        ADD CONSTRAINT reports_deleted_by_fkey
        FOREIGN KEY (deleted_by) REFERENCES users(id);
      END IF;
    END $$;
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_reports_deleted
    ON reports(is_deleted)
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS request_notifications (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      request_id UUID NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
      donor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel VARCHAR(30) NOT NULL DEFAULT 'email_and_in_app',
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (request_id, donor_id)
    )
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_notifications_donor
    ON request_notifications(donor_id)
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_request_notifications_request
    ON request_notifications(request_id)
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_queue (
      id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      to_email VARCHAR(255) NOT NULL,
      from_email VARCHAR(255) NOT NULL,
      subject VARCHAR(300) NOT NULL,
      body_html TEXT NOT NULL,
      email_type VARCHAR(60) NOT NULL DEFAULT 'general',
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      attempts INT NOT NULL DEFAULT 0,
      max_attempts INT NOT NULL DEFAULT 5,
      last_error TEXT,
      metadata JSONB,
      next_retry_at TIMESTAMPTZ,
      last_attempt_at TIMESTAMPTZ,
      sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'email_queue_status_check'
      ) THEN
        ALTER TABLE email_queue
        ADD CONSTRAINT email_queue_status_check
        CHECK (status IN ('pending','processing','sent','failed'));
      END IF;
    END $$;
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_email_queue_status_retry
    ON email_queue(status, next_retry_at, created_at)
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_email_queue_created_at
    ON email_queue(created_at DESC)
  `);

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'trg_email_queue_updated_at'
      ) THEN
        CREATE TRIGGER trg_email_queue_updated_at
          BEFORE UPDATE ON email_queue
          FOR EACH ROW
          EXECUTE FUNCTION update_updated_at();
      END IF;
    END $$;
  `);

  // Backfill date from legacy last_donated_at column when present.
  await pool.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'users' AND column_name = 'last_donated_at'
      ) THEN
        UPDATE users
        SET last_donation_date = COALESCE(last_donation_date, last_donated_at::date)
        WHERE last_donated_at IS NOT NULL;
      END IF;
    END $$;
  `);
}

module.exports = { ensureSchemaCompat };
