const pool = require('../db/pool');
const { notifyDonationReminder } = require('./emailService');

async function runDonationReminderCycle() {
  const insertedResult = await pool.query(
    `WITH eligible AS (
       SELECT u.id, u.name, u.email, u.blood_group, u.last_donation_date
       FROM users u
       WHERE u.role = 'user'
         AND u.is_banned = FALSE
         AND u.last_donation_date IS NOT NULL
         AND u.last_donation_date <= CURRENT_DATE - INTERVAL '90 days'
     ),
     inserted AS (
       INSERT INTO notifications (user_id, type, title, message, metadata)
       SELECT
         e.id,
         'donation_reminder',
         'Donation Reminder',
         'You may be eligible to donate again. Check active requests.',
         jsonb_build_object('last_donation_date', e.last_donation_date)
       FROM eligible e
       WHERE NOT EXISTS (
         SELECT 1
         FROM notifications n
         WHERE n.user_id = e.id
           AND n.type = 'donation_reminder'
           AND n.created_at >= NOW() - INTERVAL '90 days'
       )
       RETURNING user_id
     )
     SELECT e.id, e.name, e.email, e.blood_group, e.last_donation_date
     FROM eligible e
     JOIN inserted i ON i.user_id = e.id`
  );

  const remindTargets = insertedResult.rows;
  if (!remindTargets.length) {
    return { reminded: 0 };
  }

  await Promise.allSettled(remindTargets.map((donor) => notifyDonationReminder(donor)));

  return { reminded: remindTargets.length };
}

function startDonationReminderScheduler() {
  const enabled = (process.env.ENABLE_DONATION_REMINDERS || 'true') === 'true';
  if (!enabled) return;

  const hours = parseInt(process.env.DONATION_REMINDER_INTERVAL_HOURS || '24', 10);
  const intervalMs = Math.max(1, Number.isNaN(hours) ? 24 : hours) * 60 * 60 * 1000;
  const startupDelayMs = 10 * 1000;

  setTimeout(() => {
    runDonationReminderCycle()
      .then((result) => {
        if (result.reminded > 0) {
          console.log(`Donation reminders sent: ${result.reminded}`);
        }
      })
      .catch((err) => {
        console.error('Donation reminder cycle failed:', err);
      });
  }, startupDelayMs);

  setInterval(() => {
    runDonationReminderCycle()
      .then((result) => {
        if (result.reminded > 0) {
          console.log(`Donation reminders sent: ${result.reminded}`);
        }
      })
      .catch((err) => {
        console.error('Donation reminder cycle failed:', err);
      });
  }, intervalMs);
}

module.exports = {
  runDonationReminderCycle,
  startDonationReminderScheduler,
};
