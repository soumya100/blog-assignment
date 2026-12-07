const Post = require('../models/Post');
const mongoose = require('mongoose');
const env = require('../config/env');
const { getSiteOrigin } = require('./sitemapController');
const { renderArticle, snapshotKey, escapeHtml } = require('../services/articleRenderer');
const { renderSocialPng } = require('../services/socialPreview');
const PROD = 'https://devlog-client-rq1y.onrender.com';
const STAGING = 'https://devlog-staging-client-c6u8-c6u8.onrender.com';
const shells = new Map();
const snapshots = new Map();
const cards = new Map();

function remember(cache, key, value, limit) {
  cache.delete(key); cache.set(key, value);
  while (cache.size > limit) cache.delete(cache.keys().next().value);
  return value;
}
async function getShell(origin) {
  // Only fixed, owned frontend origins are contacted. No request URLs, cookies,
  // authorization headers or redirects are forwarded to this internal fetch.
  if (origin !== PROD && origin !== STAGING) throw new Error('Unapproved article frontend');
  const existing = shells.get(origin);
  if (existing && Date.now() - existing.time < 30000) return existing.promise;
  const promise = (async () => {
    const url = origin === PROD ? PROD + '/index.html' : STAGING + '/index.html';
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Accept: 'text/html' } });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('Frontend shell unavailable');
    const reader = response.body.getReader();
    const chunks=[]; let total=0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 256000) throw new Error('Frontend shell too large');
        chunks.push(Buffer.from(value));
      }
    } finally { await reader.cancel().catch(() => {}); }
    const html=Buffer.concat(chunks).toString('utf8');
    if (!html.includes('<div id="root"></div>') || !html.includes('</head>') || !html.includes('/assets/')) throw new Error('Invalid frontend shell');
    return html;
  })();
  shells.set(origin,{time:Date.now(),promise});
  try { return await promise; } catch (error) { if(shells.get(origin)?.promise===promise)shells.delete(origin); throw error; }
}
async function findPublicArticle(identifier) {
  if (typeof identifier !== 'string' || identifier.length > 220 || !/^[a-zA-Z0-9_-]+$/.test(identifier)) return null;
  const identity = mongoose.isObjectIdOrHexString(identifier)
    ? { $or: [{ _id: { $eq: new mongoose.Types.ObjectId(identifier) } }, { slug: { $eq: identifier } }] }
    : { slug: { $eq: identifier } };
  return Post.findOne({ ...identity, status: 'published', isDeleted: false })
    .select('title slug content excerpt coverImage seoTitle seoDescription canonicalUrl noIndex author createdAt publishedAt updatedAt')
    .populate('author','username').lean();
}
const isIndexable = origin => !env.STAGING_MODE && origin === PROD;
async function article(req,res,next) {
  try {
    const origin=getSiteOrigin();
    const post=await findPublicArticle(req.params.id);
    // Never serve private content, even for authenticated owners. The normal
    // SPA/API still enforces owner authorization after loading the 404 shell.
    res.set('Cache-Control','private, no-store');
    let shell;
    try { shell=await getShell(origin); } catch {
      res.set('Retry-After','30');
      return res.status(503).type('html').send('<!doctype html><title>DevLog temporarily unavailable</title><h1>Article temporarily unavailable</h1><p>Please retry shortly.</p>');
    }
    if (!post) {
      res.set('X-Robots-Tag','noindex, nofollow');
      return res.status(404).type('html').send(shell.replace(/<meta\b[^>]*name=["']robots["'][^>]*>/i,'<meta name="robots" content="noindex, nofollow">').replace('<div id="root"></div>','<div id="root"><main><h1>Article not found</h1><a href="/">Explore articles</a></main></div>'));
    }
    const indexable=isIndexable(origin);
    if (!indexable || post.noIndex) res.set('X-Robots-Tag','noindex, follow');
    const key=snapshotKey(post,shell,origin,indexable);
    // Revalidate publication state on every request before any snapshot lookup.
    // Snapshot HTML is immutable for that exact content/template fingerprint.
    const html=snapshots.get(key)||remember(snapshots,key,renderArticle(post,shell,origin,indexable),24);
    return res.type('html').send(html);
  } catch(error){ return next(error); }
}
async function social(req,res,next) {
  try {
    const post=await findPublicArticle(req.params.id);
    if (!post || env.STAGING_MODE) return res.status(404).type('text/plain').send('Image not found');
    const key=snapshotKey({id:post._id,title:post.title,author:post.author},'','',false);
    const png=cards.get(key)||remember(cards,key,renderSocialPng(post),24);
    res.set('Cache-Control','private, no-store');
    return res.type('image/png').send(png);
  } catch(error){return next(error);}
}
module.exports={article,social,findPublicArticle,getShell};
