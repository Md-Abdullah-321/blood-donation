const router = require('express').Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const {
  normalizeBangladeshiPhone,
  isValidBangladeshiPhone,
} = require('../utils/validators');
const ctrl = require('../controllers/requestController');

const BLOOD_GROUPS = ['A+','A-','B+','B-','AB+','AB-','O+','O-'];

router.get('/', ctrl.listRequests);
router.get('/my', authenticate, ctrl.getMyActivity);
router.get('/:id', optionalAuthenticate, ctrl.getRequest);

router.post('/',
  authenticate,
  [
    body('patient_name').trim().notEmpty(),
    body('blood_group').isIn(BLOOD_GROUPS),
    body('bags_needed').isInt({ min: 1, max: 10 }),
    body('hospital_name').trim().notEmpty(),
    body('hospital_city').trim().notEmpty(),
    body('contact_number')
      .trim()
      .notEmpty()
      .withMessage('Contact number is required')
      .bail()
      .customSanitizer(normalizeBangladeshiPhone)
      .custom((value) => {
        if (!isValidBangladeshiPhone(value)) {
          throw new Error('Enter a valid Bangladeshi phone number (+8801XXXXXXXXX)');
        }
        return true;
      }),
  ],
  validate, ctrl.createRequest
);

router.post('/:id/apply', authenticate, ctrl.applyToDonate);
router.post('/:id/report', authenticate, ctrl.reportRequest);
router.put('/:id/delete', authenticate, ctrl.deleteOwnRequest);

module.exports = router;
