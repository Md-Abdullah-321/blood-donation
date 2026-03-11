const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const ctrl = require('../controllers/adminController');

router.use(authenticate, requireAdmin);

router.get('/stats', ctrl.getStats);
router.get('/requests', ctrl.listRequests);
router.put('/requests/:id/action', ctrl.actionRequest);
router.get('/users', ctrl.listUsers);
router.put('/users/:id/ban', ctrl.toggleBan);
router.put('/users/:id/remove', ctrl.removeUser);
router.get('/reports', ctrl.listReports);
router.put('/reports/:id/delete', ctrl.deleteReport);
router.get('/emails/summary', ctrl.getEmailQueueSummary);
router.get('/emails', ctrl.listEmailQueue);

module.exports = router;
