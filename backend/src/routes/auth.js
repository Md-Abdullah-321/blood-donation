const router = require('express').Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const {
  normalizeBangladeshiPhone,
  isValidBangladeshiPhone,
} = require('../utils/validators');
const ctrl = require('../controllers/authController');

const BLOOD_GROUPS = ['A+','A-','B+','B-','AB+','AB-','O+','O-'];

router.post('/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').trim().isEmail().withMessage('Invalid email address').normalizeEmail(),
    body('phone')
      .trim()
      .notEmpty()
      .withMessage('Phone is required')
      .bail()
      .customSanitizer(normalizeBangladeshiPhone)
      .custom((value) => {
        if (!isValidBangladeshiPhone(value)) {
          throw new Error('Enter a valid Bangladeshi phone number (+8801XXXXXXXXX)');
        }
        return true;
      }),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('blood_group').isIn(BLOOD_GROUPS).withMessage('Invalid blood group'),
  ],
  validate, ctrl.register
);

router.post('/login',
  [
    body('email').trim().isEmail().withMessage('Invalid email address').normalizeEmail(),
    body('password').notEmpty(),
  ],
  validate, ctrl.login
);

router.get('/me', authenticate, ctrl.getMe);
router.put(
  '/profile',
  authenticate,
  [
    body('phone')
      .optional({ nullable: true })
      .customSanitizer((value) => (value ? normalizeBangladeshiPhone(value) : value))
      .custom((value) => {
        if (!value) return true;
        if (!isValidBangladeshiPhone(value)) {
          throw new Error('Enter a valid Bangladeshi phone number (+8801XXXXXXXXX)');
        }
        return true;
      }),
    body('last_donation_date').optional({ nullable: true }).isISO8601().withMessage('Invalid donation date'),
  ],
  validate,
  ctrl.updateProfile
);
router.get('/notifications', authenticate, ctrl.getNotifications);
router.put('/notifications/read', authenticate, ctrl.markNotificationsRead);
router.get('/reports', authenticate, ctrl.getMyReports);

module.exports = router;
