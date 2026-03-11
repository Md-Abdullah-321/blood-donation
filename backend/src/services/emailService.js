const nodemailer = require('nodemailer');
const pool = require('../db/pool');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_PORT === '465',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const FROM = `"${process.env.EMAIL_FROM_NAME || 'রক্তদান প্ল্যাটফর্ম'}" <${process.env.EMAIL_FROM || 'noreply@blooddonation.local'}>`;
const BASE_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

const toInt = (value, fallback, min, max) => {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const EMAIL_QUEUE_BATCH_SIZE = toInt(process.env.EMAIL_QUEUE_BATCH_SIZE || '20', 20, 1, 200);
const EMAIL_QUEUE_INTERVAL_SECONDS = toInt(
  process.env.EMAIL_QUEUE_INTERVAL_SECONDS || '10',
  10,
  2,
  300
);
const EMAIL_QUEUE_STARTUP_DELAY_SECONDS = toInt(
  process.env.EMAIL_QUEUE_STARTUP_DELAY_SECONDS || '3',
  3,
  0,
  60
);
const EMAIL_QUEUE_MAX_ATTEMPTS = toInt(process.env.EMAIL_QUEUE_MAX_ATTEMPTS || '5', 5, 1, 20);
const EMAIL_QUEUE_RETRY_BASE_SECONDS = toInt(
  process.env.EMAIL_QUEUE_RETRY_BASE_SECONDS || '30',
  30,
  5,
  600
);
const EMAIL_QUEUE_RETRY_MAX_SECONDS = toInt(
  process.env.EMAIL_QUEUE_RETRY_MAX_SECONDS || '3600',
  3600,
  30,
  86400
);

let queueTickInProgress = false;
let queueTimer = null;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildEmailLayout = (title, content) => `
  <div style="font-family: 'Hind Siliguri', Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
    <div style="padding: 18px 20px; border-radius: 14px; border: 1px solid #e2e8f0; background: #ffffff;">
      <h2 style="margin: 0 0 12px; color: #b91c1c;">${title}</h2>
      ${content}
      <p style="margin-top: 16px; color: #334155; font-size: 13px;">রক্তদান প্ল্যাটফর্ম টিম</p>
    </div>
  </div>
`;

const safeText = (value, fallback = 'প্রযোজ্য নয়') => {
  const normalized = String(value ?? '').trim();
  return normalized ? escapeHtml(normalized) : fallback;
};

const getRetryDelaySeconds = (attempt) =>
  Math.min(EMAIL_QUEUE_RETRY_MAX_SECONDS, EMAIL_QUEUE_RETRY_BASE_SECONDS * Math.pow(2, Math.max(0, attempt - 1)));

const getErrorText = (err) => String(err?.message || err || 'Unknown email error').slice(0, 1000);

async function enqueueEmail({
  to,
  subject,
  html,
  emailType = 'general',
  metadata = null,
  maxAttempts = EMAIL_QUEUE_MAX_ATTEMPTS,
}) {
  if (!to) return null;

  const result = await pool.query(
    `INSERT INTO email_queue
       (to_email, from_email, subject, body_html, email_type, status, max_attempts, metadata, next_retry_at)
     VALUES
       ($1, $2, $3, $4, $5, 'pending', $6, $7::jsonb, NOW())
     RETURNING id`,
    [
      String(to).trim().toLowerCase(),
      FROM,
      String(subject || '').trim() || '(No subject)',
      String(html || ''),
      emailType,
      maxAttempts,
      JSON.stringify(metadata || {}),
    ]
  );

  return result.rows[0]?.id || null;
}

async function enqueueBulkEmails(items) {
  if (!items.length) return { queued: 0, failed: 0 };
  const result = await Promise.allSettled(items.map((item) => enqueueEmail(item)));
  const failed = result.filter((entry) => entry.status === 'rejected').length;
  return { queued: result.length - failed, failed };
}

async function claimNextEmailJob() {
  const result = await pool.query(
    `UPDATE email_queue eq
     SET status = 'processing',
         attempts = eq.attempts + 1,
         last_attempt_at = NOW(),
         updated_at = NOW()
     WHERE eq.id = (
       SELECT id
       FROM email_queue
       WHERE status IN ('pending', 'failed')
         AND attempts < max_attempts
         AND (next_retry_at IS NULL OR next_retry_at <= NOW())
       ORDER BY
         CASE WHEN status = 'pending' THEN 0 ELSE 1 END,
         created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`
  );

  return result.rows[0] || null;
}

async function markEmailSent(emailId) {
  await pool.query(
    `UPDATE email_queue
     SET status = 'sent',
         sent_at = NOW(),
         last_error = NULL,
         next_retry_at = NULL,
         updated_at = NOW()
     WHERE id = $1`,
    [emailId]
  );
}

async function markEmailFailure(job, err) {
  const isTerminal = job.attempts >= job.max_attempts;

  if (isTerminal) {
    await pool.query(
      `UPDATE email_queue
       SET status = 'failed',
           last_error = $2,
           next_retry_at = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [job.id, getErrorText(err)]
    );
    return;
  }

  const retryAfterSeconds = getRetryDelaySeconds(job.attempts);
  await pool.query(
    `UPDATE email_queue
     SET status = 'pending',
         last_error = $2,
         next_retry_at = NOW() + make_interval(secs => $3::int),
         updated_at = NOW()
     WHERE id = $1`,
    [job.id, getErrorText(err), retryAfterSeconds]
  );
}

async function processEmailQueueBatch(batchSize = EMAIL_QUEUE_BATCH_SIZE) {
  const summary = { processed: 0, sent: 0, failed: 0 };

  for (let i = 0; i < batchSize; i += 1) {
    const job = await claimNextEmailJob();
    if (!job) break;

    summary.processed += 1;
    try {
      await transporter.sendMail({
        from: job.from_email || FROM,
        to: job.to_email,
        subject: job.subject,
        html: job.body_html,
      });
      await markEmailSent(job.id);
      summary.sent += 1;
    } catch (err) {
      await markEmailFailure(job, err);
      summary.failed += 1;
      console.error(`Email delivery failed for ${job.to_email}:`, getErrorText(err));
    }
  }

  return summary;
}

async function runEmailQueueTick() {
  if (queueTickInProgress) return;
  queueTickInProgress = true;
  try {
    const result = await processEmailQueueBatch();
    if (result.processed > 0) {
      console.log(`Email queue processed=${result.processed} sent=${result.sent} failed=${result.failed}`);
    }
  } catch (err) {
    console.error('Email queue worker tick failed:', err);
  } finally {
    queueTickInProgress = false;
  }
}

function startEmailQueueWorker() {
  const enabled = (process.env.ENABLE_EMAIL_QUEUE_WORKER || 'true') === 'true';
  if (!enabled) return;
  if (queueTimer) return;

  setTimeout(() => {
    runEmailQueueTick().catch((err) => console.error('Initial email queue run failed:', err));
  }, EMAIL_QUEUE_STARTUP_DELAY_SECONDS * 1000);

  queueTimer = setInterval(() => {
    runEmailQueueTick().catch((err) => console.error('Scheduled email queue run failed:', err));
  }, EMAIL_QUEUE_INTERVAL_SECONDS * 1000);
}

async function notifyMatchingDonors(request, donors) {
  if (!donors.length) return;

  const urgencyPrefix = request.is_emergency ? 'জরুরি: ' : '';
  const requestUrl = `${BASE_URL}/requests/${request.id}`;

  const payloads = donors
    .filter((donor) => donor?.email)
    .map((donor) => ({
      to: donor.email,
      emailType: request.is_emergency ? 'emergency_request' : 'new_request',
      metadata: {
        request_id: request.id,
        donor_id: donor.id,
        blood_group: request.blood_group,
        emergency: !!request.is_emergency,
      },
      subject: `${urgencyPrefix}${safeText(request.blood_group)} রক্ত প্রয়োজন - ${safeText(request.hospital_name)}`,
      html: buildEmailLayout(
        request.is_emergency ? 'জরুরি রক্তদানের অনুরোধ' : 'নতুন রক্তদানের অনুরোধ',
        `
          <p>আসসালামু আলাইকুম ${safeText(donor.name, 'সম্মানিত দাতা')},</p>
          <p>আপনার রক্তের গ্রুপ <strong>${safeText(request.blood_group)}</strong> এর সাথে নতুন একটি অনুরোধ মিলে গেছে। নিচে বিস্তারিত দেওয়া হলো:</p>
          <ul>
            <li><strong>রোগীর নাম:</strong> ${safeText(request.patient_name)}</li>
            <li><strong>রক্তের গ্রুপ:</strong> ${safeText(request.blood_group)}</li>
            <li><strong>প্রয়োজনীয় ব্যাগ:</strong> ${safeText(request.bags_needed)}</li>
            <li><strong>হাসপাতাল:</strong> ${safeText(request.hospital_name)}</li>
            <li><strong>অবস্থান:</strong> ${safeText(request.hospital_city)}</li>
            <li><strong>যোগাযোগ:</strong> ${safeText(request.contact_number)}</li>
            <li><strong>নোট:</strong> ${safeText(request.notes)}</li>
          </ul>
          <p>এই নোটিফিকেশন রক্তের গ্রুপ এবং নিকটবর্তী অবস্থান মিলিয়ে পাঠানো হয়েছে।</p>
          <p>
            <a href="${escapeHtml(requestUrl)}" style="display:inline-block;padding:10px 16px;background:#b91c1c;color:#fff;text-decoration:none;border-radius:8px;">
              অনুরোধটি দেখুন
            </a>
          </p>
        `
      ),
    }));

  const result = await enqueueBulkEmails(payloads);
  if (result.failed > 0) {
    console.error(`Email queue insert failed for matching donors: ${result.failed}/${payloads.length}`);
  }
}

async function notifyDonorApplied(donor, request) {
  if (!donor?.email) return;

  await enqueueEmail({
    to: donor.email,
    emailType: 'donor_applied',
    metadata: {
      request_id: request.id,
      donor_id: donor.id,
      blood_group: request.blood_group,
    },
    subject: `${safeText(request.hospital_name)} এ রক্তদানের আবেদন গ্রহণ করা হয়েছে`,
    html: buildEmailLayout(
      'আপনার আবেদন সফলভাবে জমা হয়েছে',
      `
        <p>ধন্যবাদ ${safeText(donor.name, 'সম্মানিত দাতা')}।</p>
        <p>${safeText(request.blood_group)} রক্তের অনুরোধে আপনার আবেদন আমরা পেয়েছি।</p>
        <p>অনুরোধকারীর পরবর্তী আপডেট জানতে ড্যাশবোর্ড দেখুন।</p>
        <p><a href="${escapeHtml(`${BASE_URL}/dashboard`)}">ড্যাশবোর্ডে যান</a></p>
      `
    ),
  });
}

async function notifyRequestFulfilled(requester, request) {
  if (!requester?.email) return;

  await enqueueEmail({
    to: requester.email,
    emailType: 'request_fulfilled',
    metadata: { request_id: request.id, requester_id: requester.id },
    subject: 'আপনার রক্তের অনুরোধ পূরণ হয়েছে',
    html: buildEmailLayout(
      'রক্তদাতার প্রয়োজন পূরণ হয়েছে',
      `
        <p>${safeText(requester.name, 'সম্মানিত ব্যবহারকারী')}, আপনার অনুরোধের জন্য প্রয়োজনীয় দাতা পাওয়া গেছে।</p>
        <p><strong>হাসপাতাল:</strong> ${safeText(request.hospital_name)}</p>
        <p><strong>রক্তের গ্রুপ:</strong> ${safeText(request.blood_group)}</p>
      `
    ),
  });
}

async function notifyDonationReminder(donor) {
  if (!donor?.email) return;

  await enqueueEmail({
    to: donor.email,
    emailType: 'donation_reminder',
    metadata: { donor_id: donor.id, blood_group: donor.blood_group },
    subject: 'রক্তদানের স্মরণবার্তা: আপনি আবার দান করতে পারেন',
    html: buildEmailLayout(
      'রক্তদানের স্মরণবার্তা',
      `
        <p>প্রিয় ${safeText(donor.name, 'দাতা')},</p>
        <p>আপনার শেষ রক্তদানের প্রায় ৯০ দিন হয়ে গেছে। সুস্থ থাকলে আপনি আবার রক্তদান করতে পারেন।</p>
        <p><a href="${escapeHtml(`${BASE_URL}/requests`)}">চলমান অনুরোধগুলো দেখুন</a></p>
      `
    ),
  });
}

module.exports = {
  enqueueEmail,
  processEmailQueueBatch,
  startEmailQueueWorker,
  notifyMatchingDonors,
  notifyDonorApplied,
  notifyRequestFulfilled,
  notifyDonationReminder,
};
