const express = require('express');
const env = require('../config/env');
const authRoutes = require('./authRoutes');
const postRoutes = require('./postRoutes');
const commentRoutes = require('./commentRoutes');
const adminRoutes = require('./adminRoutes');
const savedPostRoutes = require('./savedPostRoutes');
const draftRoutes = require('./draftRoutes');
const readingHistoryRoutes = require('./readingHistoryRoutes');
const communityRoutes = require('./communityRoutes');
const rssRoutes = require('./rssRoutes');
const { getSitemap } = require('../controllers/sitemapController');
const uploadRoutes = require('./uploadRoutes');
const analyticsRoutes = require('./analyticsRoutes');
const newsletterRoutes = require('./newsletterRoutes');
const contentCollectionRoutes = require('./contentCollectionRoutes');
const mentionRoutes = require('./mentionRoutes');
const aiRoutes = require('./aiRoutes');
const { successResponse } = require('../utils/apiResponse');

const router = express.Router();

// Health Check
router.get('/health', (req, res) => {
  res.set('Cache-Control', 'no-store');
  return successResponse(res, 200, 'DevLog API is healthy', {
    status: 'UP',
    environment: env.STAGING_MODE ? 'staging' : env.NODE_ENV,
    ...(env.STAGING_MODE ? { serviceOrigin: new URL(env.BACKEND_URL).origin } : {}),
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Mount Versioned Routes
router.use('/auth', authRoutes);
router.use('/posts', postRoutes);
router.use('/comments', commentRoutes);
router.use('/admin', adminRoutes);
router.use('/saved-posts', savedPostRoutes);
router.use('/drafts', draftRoutes);
router.use('/reading-history', readingHistoryRoutes);
router.use('/community', communityRoutes);
router.use('/rss.xml', rssRoutes);
router.get('/sitemap.xml', getSitemap);
router.use('/uploads', uploadRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/newsletter', newsletterRoutes);
router.use('/library', contentCollectionRoutes);
router.use('/mentions', mentionRoutes);
router.use('/users', require('./publicUserRoutes'));
router.use('/ai', aiRoutes);

module.exports = router;
