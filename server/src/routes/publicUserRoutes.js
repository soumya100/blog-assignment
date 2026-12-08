const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { suggestUsers, getPublicProfile } = require('../controllers/publicUserController');
router.get('/suggestions', requireAuth, suggestUsers);
router.get('/profile/:username', getPublicProfile);
module.exports = router;
