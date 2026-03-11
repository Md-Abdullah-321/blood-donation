const pool = require('../db/pool');
const {
  notifyMatchingDonors,
  notifyDonorApplied,
  notifyRequestFulfilled,
} = require('../services/emailService');

const DONOR_NOTIFICATION_LIMIT = (() => {
  const parsed = parseInt(process.env.REQUEST_NOTIFICATION_MAX_RECIPIENTS || '120', 10);
  if (Number.isNaN(parsed)) return 120;
  return Math.min(500, Math.max(1, parsed));
})();

const normalizeLocationToken = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const parseLocationParts = (value) => {
  const parts = String(value || '')
    .split(',')
    .map((part) => normalizeLocationToken(part))
    .filter(Boolean);

  return {
    division: parts[0] || '',
    district: parts[1] || '',
    postOffice: parts[2] || '',
    area: parts.slice(3).join(', '),
  };
};

const toNumericCoord = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const haversineKm = (lat1, lon1, lat2, lon2) => {
  if ([lat1, lon1, lat2, lon2].some((value) => value === null)) return null;

  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
};

const getLocationTier = (requestLocation, donorLocation) => {
  if (
    requestLocation.division &&
    donorLocation.division &&
    requestLocation.division === donorLocation.division
  ) {
    if (
      requestLocation.district &&
      donorLocation.district &&
      requestLocation.district === donorLocation.district
    ) {
      if (
        requestLocation.postOffice &&
        donorLocation.postOffice &&
        requestLocation.postOffice === donorLocation.postOffice
      ) {
        return 0;
      }
      return 1;
    }
    return 2;
  }
  return 3;
};

// GET /api/requests
const listRequests = async (req, res) => {
  try {
    const { blood_group, city, emergency, page = 1, limit = 20 } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (safePage - 1) * safeLimit;

    const conditions = [
      `r.status = 'open'`,
      `COALESCE(r.deleted_by_admin, FALSE) = FALSE`,
      `COALESCE(r.deleted_by_user, FALSE) = FALSE`,
      `u.is_removed = FALSE`,
    ];
    const params = [];

    if (blood_group) {
      params.push(blood_group);
      conditions.push(`r.blood_group = $${params.length}`);
    }
    if (city) {
      params.push(`%${city}%`);
      conditions.push(`r.hospital_city ILIKE $${params.length}`);
    }
    if (emergency === 'true') {
      conditions.push(`r.is_emergency = TRUE`);
    }

    const where = conditions.join(' AND ');
    params.push(safeLimit, offset);

    const result = await pool.query(
      `SELECT
         r.*,
         u.name AS requester_name,
         (r.bags_needed - r.bags_fulfilled) AS bags_remaining,
         (
           SELECT COUNT(*)
           FROM donation_applications da
           WHERE da.request_id = r.id AND da.status != 'cancelled'
         ) AS applicant_count
       FROM blood_requests r
       JOIN users u ON u.id = r.requester_id
       WHERE ${where}
       ORDER BY
         CASE
           WHEN r.is_emergency = TRUE AND r.bags_fulfilled < r.bags_needed THEN 0
           ELSE 1
         END,
         r.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const countResult = await pool.query(
      `SELECT COUNT(*)
       FROM blood_requests r
       JOIN users u ON u.id = r.requester_id
       WHERE ${where}`,
      params.slice(0, -2)
    );

    res.json({
      requests: result.rows,
      total: parseInt(countResult.rows[0].count, 10),
      page: safePage,
      limit: safeLimit,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch requests' });
  }
};

// GET /api/requests/:id
const getRequest = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         r.*,
         u.name AS requester_name,
         u.phone AS requester_phone,
         (r.bags_needed - r.bags_fulfilled) AS bags_remaining
       FROM blood_requests r
       JOIN users u ON u.id = r.requester_id
       WHERE r.id = $1`,
      [req.params.id]
    );

    const request = result.rows[0];
    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const canSeeRemoved =
      req.user && (req.user.id === request.requester_id || req.user.role === 'admin');
    if (request.status === 'removed' && !canSeeRemoved) {
      return res.status(404).json({ error: 'Request not found' });
    }

    let applicants = [];
    if (canSeeRemoved) {
      const appResult = await pool.query(
        `SELECT da.id, da.status, da.created_at, u.name, u.phone, u.blood_group
         FROM donation_applications da
         JOIN users u ON u.id = da.donor_id
         WHERE da.request_id = $1
         ORDER BY da.created_at DESC`,
        [req.params.id]
      );
      applicants = appResult.rows;
    }

    res.json({ ...request, applicants });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch request' });
  }
};

// POST /api/requests
const createRequest = async (req, res) => {
  try {
    const {
      patient_name,
      blood_group,
      bags_needed,
      hospital_name,
      hospital_city,
      contact_number,
      notes,
      is_emergency,
      latitude,
      longitude,
    } = req.body;

    const result = await pool.query(
      `INSERT INTO blood_requests
         (requester_id, patient_name, blood_group, bags_needed, hospital_name, hospital_city, contact_number, notes, is_emergency, latitude, longitude)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        req.user.id,
        patient_name,
        blood_group,
        bags_needed,
        hospital_name,
        hospital_city,
        contact_number,
        notes || null,
        !!is_emergency,
        latitude || null,
        longitude || null,
      ]
    );

    const newRequest = result.rows[0];

    // Async donor notifications:
    // - matching blood group
    // - nearest location first (same post office/district/division)
    // - not donated in the last 3 months
    // - deduped per request by request_notifications unique constraint
    (async () => {
      const eligibleResult = await pool.query(
        `SELECT u.id, u.name, u.email, u.city, u.latitude, u.longitude, u.created_at
         FROM users u
         WHERE u.role = 'user'
           AND u.is_banned = FALSE
           AND u.is_removed = FALSE
           AND u.id != $2
           AND u.blood_group = $1
           AND (
             u.last_donation_date IS NULL OR
             u.last_donation_date <= CURRENT_DATE - INTERVAL '3 months'
           )`,
        [blood_group, req.user.id]
      );

      if (!eligibleResult.rows.length) return;

      const requestLocation = parseLocationParts(hospital_city);
      const requestLat = toNumericCoord(latitude ?? newRequest.latitude);
      const requestLng = toNumericCoord(longitude ?? newRequest.longitude);

      const rankedDonors = eligibleResult.rows
        .map((donor) => {
          const donorLocation = parseLocationParts(donor.city);
          const donorLat = toNumericCoord(donor.latitude);
          const donorLng = toNumericCoord(donor.longitude);
          return {
            ...donor,
            locationTier: getLocationTier(requestLocation, donorLocation),
            distanceKm: haversineKm(requestLat, requestLng, donorLat, donorLng),
          };
        })
        .sort((a, b) => {
          if (a.locationTier !== b.locationTier) return a.locationTier - b.locationTier;

          const aHasDistance = a.distanceKm !== null;
          const bHasDistance = b.distanceKm !== null;
          if (aHasDistance && bHasDistance && a.distanceKm !== b.distanceKm) {
            return a.distanceKm - b.distanceKm;
          }
          if (aHasDistance && !bHasDistance) return -1;
          if (!aHasDistance && bHasDistance) return 1;

          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        });

      const nearestLocationDonors = rankedDonors.filter((donor) => donor.locationTier <= 2);
      const selectedCandidates = (
        nearestLocationDonors.length ? nearestLocationDonors : rankedDonors
      ).slice(0, DONOR_NOTIFICATION_LIMIT);
      if (!selectedCandidates.length) return;

      const insertedResult = await pool.query(
        `INSERT INTO request_notifications (request_id, donor_id, channel)
         SELECT $1::uuid, UNNEST($2::uuid[]), 'email_and_in_app'
         ON CONFLICT (request_id, donor_id) DO NOTHING
         RETURNING donor_id`,
        [newRequest.id, selectedCandidates.map((donor) => donor.id)]
      );

      const insertedIds = new Set(insertedResult.rows.map((row) => row.donor_id));
      const donors = selectedCandidates
        .filter((donor) => insertedIds.has(donor.id))
        .map((donor) => ({ id: donor.id, name: donor.name, email: donor.email }));
      if (!donors.length) return;

      await notifyMatchingDonors(newRequest, donors);

      const notifValues = donors
        .map(
          (_, i) =>
            `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5}::jsonb)`
        )
        .join(',');
      const notifParams = donors.flatMap((donor) => [
        donor.id,
        is_emergency ? 'emergency_request' : 'new_request',
        `${is_emergency ? 'Emergency: ' : ''}Blood Needed - ${blood_group}`,
        `${bags_needed} bag(s) needed at ${hospital_name}, ${hospital_city}`,
        JSON.stringify({
          request_id: newRequest.id,
          is_emergency: !!is_emergency,
          blood_group: blood_group,
          bags_needed: Number(bags_needed),
          hospital_name: hospital_name,
          hospital_city: hospital_city,
        }),
      ]);

      await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, metadata)
         VALUES ${notifValues}`,
        notifParams
      );
    })().catch((err) => {
      console.error('Donor notification flow failed:', err);
    });

    res.status(201).json(newRequest);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create request' });
  }
};

// POST /api/requests/:id/apply
const applyToDonate = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const reqResult = await client.query(
      `SELECT * FROM blood_requests WHERE id = $1 FOR UPDATE`,
      [req.params.id]
    );
    const request = reqResult.rows[0];

    if (!request) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Request not found' });
    }
    if (request.deleted_by_admin || request.deleted_by_user || request.status === 'removed') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Request is no longer available' });
    }
    if (request.status !== 'open') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Request is no longer open' });
    }
    if (request.requester_id === req.user.id) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Cannot apply to your own request' });
    }
    if (request.bags_fulfilled >= request.bags_needed) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'All donors found' });
    }

    const existing = await client.query(
      `SELECT id FROM donation_applications WHERE request_id = $1 AND donor_id = $2`,
      [request.id, req.user.id]
    );
    if (existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Already applied' });
    }

    const appResult = await client.query(
      `INSERT INTO donation_applications (request_id, donor_id) VALUES ($1, $2) RETURNING *`,
      [request.id, req.user.id]
    );

    const newFulfilled = request.bags_fulfilled + 1;
    const newStatus = newFulfilled >= request.bags_needed ? 'fulfilled' : 'open';

    await client.query(
      `UPDATE blood_requests SET bags_fulfilled = $1, status = $2 WHERE id = $3`,
      [newFulfilled, newStatus, request.id]
    );

    await client.query('COMMIT');
    const application = appResult.rows[0];
    res.status(201).json(application);

    // Post-commit side effects should never fail the already successful apply call.
    (async () => {
      const donorResult = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
      const donor = donorResult.rows[0];
      if (!donor) return;

      await notifyDonorApplied(donor, request);

      await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, metadata)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          request.requester_id,
          'donor_applied',
          'A donor applied to your request',
          `${donor.name} applied to donate ${request.blood_group} blood.`,
          JSON.stringify({
            request_id: request.id,
            donor_id: donor.id,
            donor_name: donor.name,
            blood_group: request.blood_group,
          }),
        ]
      );

      if (newStatus === 'fulfilled') {
        const requesterResult = await pool.query('SELECT * FROM users WHERE id = $1', [
          request.requester_id,
        ]);
        const requester = requesterResult.rows[0];
        if (requester) {
          await notifyRequestFulfilled(requester, request);
        }

        await pool.query(
          `INSERT INTO notifications (user_id, type, title, message, metadata)
           VALUES ($1, $2, $3, $4, $5::jsonb)`,
          [
            request.requester_id,
            'request_fulfilled',
            'Request fulfilled',
            `All required donors have been found for ${request.hospital_name}.`,
            JSON.stringify({ request_id: request.id }),
          ]
        );
      }
    })().catch((err) => {
      console.error('Post-apply notification flow failed:', err);
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to apply' });
  } finally {
    client.release();
  }
};

// POST /api/requests/:id/report
const reportRequest = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const reason = req.body?.reason?.trim();
    if (!reason) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Reason is required' });
    }

    const reqResult = await client.query(
      `SELECT id, status, deleted_by_admin, deleted_by_user
       FROM blood_requests
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id]
    );
    const targetRequest = reqResult.rows[0];
    if (!targetRequest) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Request not found' });
    }

    if (
      targetRequest.deleted_by_admin ||
      targetRequest.deleted_by_user ||
      targetRequest.status === 'removed'
    ) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Cannot report a removed request' });
    }

    const existingReport = await client.query(
      `SELECT id, is_deleted
       FROM reports
       WHERE request_id = $1 AND reporter_id = $2
       FOR UPDATE`,
      [req.params.id, req.user.id]
    );

    if (existingReport.rows[0] && existingReport.rows[0].is_deleted === false) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Already reported' });
    }

    if (existingReport.rows[0] && existingReport.rows[0].is_deleted === true) {
      await client.query(
        `UPDATE reports
         SET reason = $1,
             is_deleted = FALSE,
             deleted_at = NULL,
             deleted_by = NULL,
             admin_delete_reason = NULL,
             created_at = NOW()
         WHERE id = $2`,
        [reason, existingReport.rows[0].id]
      );
    } else {
      await client.query(
        `INSERT INTO reports (request_id, reporter_id, reason) VALUES ($1, $2, $3)`,
        [req.params.id, req.user.id, reason]
      );
    }

    const countResult = await client.query(
      `SELECT COUNT(*) FROM reports WHERE request_id = $1 AND is_deleted = FALSE`,
      [req.params.id]
    );

    if (parseInt(countResult.rows[0].count, 10) >= 5 && targetRequest.status === 'open') {
      await client.query(`UPDATE blood_requests SET status = 'review' WHERE id = $1`, [req.params.id]);
    }

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return res.status(409).json({ error: 'Already reported' });
    console.error(err);
    res.status(500).json({ error: 'Failed to report' });
  } finally {
    client.release();
  }
};

// GET /api/requests/my
const getMyActivity = async (req, res) => {
  try {
    const requests = await pool.query(
      `SELECT *, (bags_needed - bags_fulfilled) AS bags_remaining
       FROM blood_requests
       WHERE requester_id = $1
       ORDER BY
         CASE
           WHEN is_emergency = TRUE AND status = 'open' AND bags_fulfilled < bags_needed THEN 0
           ELSE 1
         END,
         created_at DESC`,
      [req.user.id]
    );

    const applications = await pool.query(
      `SELECT da.*, r.hospital_name, r.hospital_city, r.blood_group, r.bags_needed, r.status AS request_status
       FROM donation_applications da
       JOIN blood_requests r ON r.id = da.request_id
       WHERE da.donor_id = $1
       ORDER BY da.created_at DESC`,
      [req.user.id]
    );

    res.json({ requests: requests.rows, applications: applications.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
};

// PUT /api/requests/:id/delete
const deleteOwnRequest = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT id, requester_id, deleted_by_admin, deleted_by_user
       FROM blood_requests
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id]
    );

    const request = existing.rows[0];
    if (!request) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Request not found' });
    }

    if (request.requester_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Only the requester can delete this request' });
    }

    if (request.deleted_by_admin) {
      await client.query('ROLLBACK');
      return res
        .status(403)
        .json({ error: 'Request was removed by admin and cannot be deleted by requester' });
    }

    if (request.deleted_by_user) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Request already deleted' });
    }

    const updateResult = await client.query(
      `UPDATE blood_requests
       SET status = 'removed',
           deleted_by_user = TRUE,
           user_deleted_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [req.params.id]
    );

    await client.query(
      `UPDATE donation_applications
       SET status = 'cancelled'
       WHERE request_id = $1 AND status = 'pending'`,
      [req.params.id]
    );

    await client.query('COMMIT');
    return res.json(updateResult.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return res.status(500).json({ error: 'Failed to delete request' });
  } finally {
    client.release();
  }
};

module.exports = {
  listRequests,
  getRequest,
  createRequest,
  applyToDonate,
  reportRequest,
  getMyActivity,
  deleteOwnRequest,
};
