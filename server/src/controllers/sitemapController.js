const Post = require('../models/Post');
const env = require('../config/env');

const escapeXml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const getSiteOrigin = () => {
  const url = new URL(env.CLIENT_URL.split(',')[0].trim());
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      (env.NODE_ENV === 'production' && url.protocol !== 'https:')) {
    throw new Error('Invalid public frontend origin');
  }
  return url.origin;
};

const getSitemap = async (req, res, next) => {
  try {
    if (env.STAGING_MODE) {
      res.set('X-Robots-Tag', 'noindex, nofollow');
      return res.status(404).type('text/plain').send('Sitemap unavailable on staging');
    }
    const origin = getSiteOrigin();
    const posts = await Post.find({ status: 'published', isDeleted: false, noIndex: { $ne: true } })
      .select('slug updatedAt publishedAt canonicalUrl')
      .sort({ updatedAt: -1, _id: 1 }).limit(49997).lean();
    const entries = ['/', '/community', '/newsletter'].map(path => '<url><loc>' + escapeXml(origin + path) + '</loc></url>');
    for (const post of posts) {
      if (typeof post.slug !== 'string' || !post.slug) continue;
      const link = origin + '/posts/' + encodeURIComponent(post.slug);
      if (post.canonicalUrl) {
        try {
          const canonical = new URL(post.canonicalUrl, origin);
          canonical.hash = '';
          if (canonical.href !== link) continue;
        } catch { continue; }
      }
      const date = new Date(post.updatedAt || post.publishedAt);
      const lastmod = Number.isFinite(date.getTime()) ? '<lastmod>' + date.toISOString() + '</lastmod>' : '';
      entries.push('<url><loc>' + escapeXml(link) + '</loc>' + lastmod + '</url>');
    }
    res.set('Cache-Control', 'public, max-age=300');
    return res.status(200).type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries.join('') + '</urlset>');
  } catch (error) { return next(error); }
};
module.exports = { getSitemap, getSiteOrigin };
