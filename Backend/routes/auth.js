const { Router } = require('express');
const auth = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const router = Router();

router.post('/signup', auth.signup);
router.post('/login', auth.login);
router.post('/google', auth.google);
router.get('/me', requireAuth, auth.me);

module.exports = router;
