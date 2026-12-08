const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { suggestUsers, getPublicProfile, getMyConnections } = require('../controllers/publicUserController');
router.get('/suggestions', requireAuth, suggestUsers);
router.get('/profile/:username', getPublicProfile);
router.get('/me/connections/:direction', requireAuth, getMyConnections);
module.exports = router;
