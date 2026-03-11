const pool = require('../db/pool');

// GET /api/admin/requests?status=review
const listRequests = async (req, res) => {
  try {
    const { status = 'review', page = 1, limit = 20 } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;

    const result = await pool.query(
      `SELECT
         r.*,
         u.name AS requester_name,
         u.email AS requester_email,
         (
           SELECT COUNT(*)
           FROM reports rp
           WHERE rp.request_id = r.id AND rp.is_deleted = FALSE
         ) AS report_count,
         (
           SELECT COUNT(*)
           FROM donation_applications da
           WHERE da.request_id = r.id
         ) AS applicant_count
       FROM blood_requests r
       JOIN users u ON u.id = r.requester_id
       WHERE r.status = $1
       ORDER BY r.updated_at DESC
       LIMIT $2 OFFSET $3`,
      [status, safeLimit, offset]
    );

    const count = await pool.query(
      `SELECT COUNT(*) FROM blood_requests WHERE status = $1`,
      [status]
    );

    res.json({
      requests: result.rows,
      total: parseInt(count.rows[0].count, 10),
      page: safePage,
      limit: safeLimit,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch requests' });
  }
};

// PUT /api/admin/requests/:id/action
const actionRequest = async (req, res) => {
  try {
    const { action, reason } = req.body; // approve | remove | close
    const statusMap = { approve: 'open', remove: 'removed', close: 'closed' };
    const newStatus = statusMap[action];
    if (!newStatus) return res.status(400).json({ error: 'Invalid action' });

    let updateQuery = `UPDATE blood_requests SET status = $1`;
    const params = [newStatus];

    if (action === 'remove') {
      params.push(reason?.trim() || 'Removed by admin');
      updateQuery += `, deleted_by_admin = TRUE, admin_delete_reason = $2, admin_deleted_at = NOW()`;
    }

    if (action === 'approve') {
      updateQuery += `, deleted_by_admin = FALSE, admin_delete_reason = NULL, admin_deleted_at = NULL`;
    }

    params.push(req.params.id);
    const idParam = params.length;
    updateQuery += ` WHERE id = $${idParam} RETURNING *`;

    const result = await pool.query(updateQuery, params);
    const updated = result.rows[0];
    if (!updated) return res.status(404).json({ error: 'Request not found' });

    if (action === 'remove') {
      await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, metadata)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          updated.requester_id,
          'request_removed_admin',
          'Your request was removed by admin',
          updated.admin_delete_reason || 'Admin removed your request.',
          JSON.stringify({
            request_id: updated.id,
            reason: updated.admin_delete_reason || '',
          }),
        ]
      );
    }

    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update request' });
  }
};

// GET /api/admin/users
const listUsers = async (req, res) => {
  try {
    const { search, status = 'active', page = 1, limit = 20 } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;
    const params = [];
    let where = `role = 'user'`;

    if (status === 'active') {
      where += ` AND is_removed = FALSE AND is_banned = FALSE`;
    } else if (status === 'banned') {
      where += ` AND is_removed = FALSE AND is_banned = TRUE`;
    } else if (status === 'removed') {
      where += ` AND is_removed = TRUE`;
    }

    if (search) {
      params.push(`%${search}%`);
      where += ` AND (name ILIKE $${params.length} OR email ILIKE $${params.length})`;
    }

    params.push(safeLimit, offset);
    const result = await pool.query(
      `SELECT
         id, name, email, blood_group, city, is_banned, is_removed, removed_at, removed_reason, is_verified, last_donation_date, created_at,
         (SELECT COUNT(*) FROM blood_requests r WHERE r.requester_id = users.id) AS request_count,
         (SELECT COUNT(*) FROM donation_applications da WHERE da.donor_id = users.id) AS donation_count
       FROM users
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const count = await pool.query(`SELECT COUNT(*) FROM users WHERE ${where}`, params.slice(0, -2));
    const countsResult = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE role = 'user')::int AS all,
         COUNT(*) FILTER (WHERE role = 'user' AND is_removed = FALSE AND is_banned = FALSE)::int AS active,
         COUNT(*) FILTER (WHERE role = 'user' AND is_removed = FALSE AND is_banned = TRUE)::int AS banned,
         COUNT(*) FILTER (WHERE role = 'user' AND is_removed = TRUE)::int AS removed
       FROM users`
    );

    res.json({
      users: result.rows,
      total: parseInt(count.rows[0].count, 10),
      page: safePage,
      limit: safeLimit,
      counts: countsResult.rows[0],
      status,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
};

// PUT /api/admin/users/:id/ban
const toggleBan = async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE users
       SET is_banned = NOT is_banned
       WHERE id = $1 AND role != 'admin' AND is_removed = FALSE
       RETURNING id, name, email, is_banned, is_removed`,
      [req.params.id]
    );

    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update user' });
  }
};

// PUT /api/admin/users/:id/remove
const removeUser = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`UPDATE users SET removed_by = NULL WHERE removed_by = $1`, [req.params.id]);
    await client.query(`UPDATE reports SET deleted_by = NULL WHERE deleted_by = $1`, [req.params.id]);

    const userResult = await client.query(
      `DELETE FROM users
       WHERE id = $1 AND role != 'admin'
       RETURNING id, name, email`,
      [req.params.id]
    );

    const removedUser = userResult.rows[0];
    if (!removedUser) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'User not found' });
    }

    await client.query('COMMIT');
    res.json(removedUser);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to remove user' });
  } finally {
    client.release();
  }
};

// GET /api/admin/reports
const listReports = async (req, res) => {
  try {
    const { include_deleted = 'true' } = req.query;
    const where = include_deleted === 'true' ? '' : 'WHERE rp.is_deleted = FALSE';

    const result = await pool.query(
      `SELECT
         rp.id,
         rp.reason,
         rp.created_at,
         rp.is_deleted,
         rp.deleted_at,
         rp.admin_delete_reason,
         u.name AS reporter_name,
         u.email AS reporter_email,
         d.name AS deleted_by_name,
         r.id AS request_id,
         r.hospital_name,
         r.blood_group,
         r.status AS request_status
       FROM reports rp
       JOIN users u ON u.id = rp.reporter_id
       JOIN blood_requests r ON r.id = rp.request_id
       LEFT JOIN users d ON d.id = rp.deleted_by
       ${where}
       ORDER BY rp.created_at DESC
       LIMIT 200`
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
};

// GET /api/admin/emails
const listEmailQueue = async (req, res) => {
  try {
    const { status = 'all', search = '', page = 1, limit = 25 } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const offset = (safePage - 1) * safeLimit;

    const allowedStatuses = new Set(['pending', 'processing', 'sent', 'failed']);
    const conditions = [];
    const params = [];

    if (status !== 'all' && allowedStatuses.has(status)) {
      params.push(status);
      conditions.push(`eq.status = $${params.length}`);
    }

    if (search?.trim()) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(eq.to_email ILIKE $${idx} OR eq.subject ILIKE $${idx} OR eq.email_type ILIKE $${idx} OR COALESCE(eq.last_error,'') ILIKE $${idx})`
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(safeLimit, offset);

    const listResult = await pool.query(
      `SELECT
         eq.id,
         eq.to_email,
         eq.subject,
         eq.email_type,
         eq.status,
         eq.attempts,
         eq.max_attempts,
         eq.last_error,
         eq.last_attempt_at,
         eq.sent_at,
         eq.created_at
       FROM email_queue eq
       ${where}
       ORDER BY eq.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM email_queue eq ${where}`,
      params.slice(0, -2)
    );

    res.json({
      items: listResult.rows,
      total: parseInt(countResult.rows[0].count, 10),
      page: safePage,
      limit: safeLimit,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch email queue' });
  }
};

// GET /api/admin/emails/summary
const getEmailQueueSummary = async (req, res) => {
  try {
    const totalsResult = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
         COUNT(*) FILTER (WHERE status = 'processing')::int AS processing,
         COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
         COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS last_24h_total,
         COUNT(*) FILTER (WHERE sent_at >= NOW() - INTERVAL '24 hours')::int AS last_24h_sent,
         COUNT(*) FILTER (
           WHERE status = 'failed'
             AND updated_at >= NOW() - INTERVAL '24 hours'
         )::int AS last_24h_failed
       FROM email_queue`
    );

    const byTypeResult = await pool.query(
      `SELECT email_type, COUNT(*)::int AS count
       FROM email_queue
       GROUP BY email_type
       ORDER BY count DESC, email_type ASC`
    );

    res.json({
      ...totalsResult.rows[0],
      by_type: byTypeResult.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch email summary' });
  }
};

// PUT /api/admin/reports/:id/delete
const deleteReport = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { reason } = req.body || {};
    const reportResult = await client.query(
      `UPDATE reports
       SET is_deleted = TRUE,
           deleted_at = NOW(),
           deleted_by = $2,
           admin_delete_reason = $3
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING *`,
      [req.params.id, req.user.id, reason?.trim() || 'Deleted by admin']
    );

    const report = reportResult.rows[0];
    if (!report) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Report not found' });
    }

    // Inform reporter.
    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        report.reporter_id,
        'report_deleted_admin',
        'Your report was removed by admin',
        report.admin_delete_reason || 'Your report was removed by admin.',
        JSON.stringify({
          report_id: report.id,
          request_id: report.request_id,
          reason: report.admin_delete_reason || '',
        }),
      ]
    );

    const activeCountResult = await client.query(
      `SELECT COUNT(*) FROM reports WHERE request_id = $1 AND is_deleted = FALSE`,
      [report.request_id]
    );
    const activeCount = parseInt(activeCountResult.rows[0].count, 10);

    if (activeCount < 5) {
      await client.query(
        `UPDATE blood_requests
         SET status = CASE
                        WHEN status = 'review' AND deleted_by_admin = FALSE THEN 'open'
                        ELSE status
                      END
         WHERE id = $1`,
        [report.request_id]
      );
    }

    await client.query('COMMIT');
    res.json({ success: true, report_id: report.id });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to delete report' });
  } finally {
    client.release();
  }
};

// GET /api/admin/stats
const getStats = async (req, res) => {
  try {
    const [users, requests, apps, reports, emergency] = await Promise.all([
      pool.query(`SELECT COUNT(*) FROM users WHERE role = 'user' AND is_removed = FALSE`),
      pool.query(`SELECT status, COUNT(*) FROM blood_requests GROUP BY status`),
      pool.query(`SELECT COUNT(*) FROM donation_applications WHERE status != 'cancelled'`),
      pool.query(`SELECT COUNT(*) FROM blood_requests WHERE status = 'review'`),
      pool.query(`SELECT COUNT(*) FROM blood_requests WHERE is_emergency = TRUE AND status = 'open'`),
    ]);

    const requestsByStatus = {};
    requests.rows.forEach((r) => {
      requestsByStatus[r.status] = parseInt(r.count, 10);
    });

    res.json({
      total_users: parseInt(users.rows[0].count, 10),
      total_donations: parseInt(apps.rows[0].count, 10),
      flagged_requests: parseInt(reports.rows[0].count, 10),
      open_emergencies: parseInt(emergency.rows[0].count, 10),
      requests_by_status: requestsByStatus,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

module.exports = {
  listRequests,
  actionRequest,
  listUsers,
  toggleBan,
  removeUser,
  listReports,
  listEmailQueue,
  getEmailQueueSummary,
  deleteReport,
  getStats,
};
