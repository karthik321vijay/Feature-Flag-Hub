const router = require('express').Router();
const v = require('../validators/schemas');
const validate = require('../middleware/validate');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { apiKeyAuth } = require('../middleware/apiKeyAuth');
const { authLimiter, evaluateLimiter } = require('../middleware/rateLimit');

const auth = require('../controllers/authController');
const flags = require('../controllers/flagController');
const keys = require('../controllers/apiKeyController');
const auditCtl = require('../controllers/auditController');
const stats = require('../controllers/statsController');
const evaluation = require('../controllers/evaluateController');

router.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// Auth
router.post('/auth/register', authLimiter, validate(v.register), auth.register);
router.post('/auth/login', authLimiter, validate(v.login), auth.login);
router.get('/auth/me', authenticate, auth.me);

// Flags (read: any signed-in user, write: admin)
router.get('/flags/export', authenticate, flags.exportAll);
router.post('/flags/import', authenticate, requireAdmin, validate(v.importFlags), flags.importMany);
router.get('/flags', authenticate, flags.list);
router.post('/flags', authenticate, requireAdmin, validate(v.createFlag), flags.create);
router.get('/flags/:key', authenticate, flags.getOne);
router.put('/flags/:key', authenticate, requireAdmin, validate(v.updateFlag), flags.updateDetails);
router.put('/flags/:key/environments/:env', authenticate, requireAdmin, validate(v.envConfig), flags.updateEnvironment);
router.post('/flags/:key/kill', authenticate, requireAdmin, validate(v.kill), flags.setKilled);
router.post('/flags/:key/archive', authenticate, requireAdmin, validate(v.archive), flags.setArchived);
router.delete('/flags/:key', authenticate, requireAdmin, flags.remove);

// API keys
router.get('/keys', authenticate, keys.list);
router.post('/keys', authenticate, requireAdmin, validate(v.createKey), keys.create);
router.delete('/keys/:id', authenticate, requireAdmin, keys.revoke);

// Audit and analytics
router.get('/audit', authenticate, auditCtl.list);
router.get('/stats/summary', authenticate, stats.summary);

// Evaluation
router.post('/evaluate', evaluateLimiter, apiKeyAuth, validate(v.evaluateOne), evaluation.evaluateOne);
router.post('/evaluate/all', evaluateLimiter, apiKeyAuth, validate(v.evaluateAll), evaluation.evaluateEvery);
router.post('/playground/evaluate', authenticate, validate(v.playground), evaluation.playground);

module.exports = router;
