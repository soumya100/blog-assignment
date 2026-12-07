// Render an explicitly selected local DevLog JSON export, never remote HTML.
const fs = require('node:fs/promises');
const path = require('node:path');
const { renderArticle } = require('../services/articleRenderer');
const ORIGIN = 'https://devlog-client-rq1y.onrender.com';
const MAX_BYTES = 32 * 1024 * 1024;
const SHELL = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>DevLog offline preview</title><style>body{font:17px/1.7 system-ui,sans-serif;color:#172033;padding:24px;margin:auto;max-width:820px}pre,.markdown-table-wrap{overflow:auto}p,h1,h2,h3,li{overflow-wrap:anywhere}img{max-width:100%}td,th{border:1px solid #ccd5df;padding:6px}table{border-collapse:collapse}</style></head><body><div id="root"></div></body></html>';
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,220}$/.test(value);
const bounded = (value, max) => typeof value === 'string' ? value.slice(0,max) : '';
function prepareSnapshots(payload, identifiers) {
  if (payload?.format !== 'devlog-post-export-v1' || !Array.isArray(payload.posts)) throw new Error('Use a local DevLog JSON article export');
  if (!identifiers.length || identifiers.length > 50 || identifiers.some(id => !validId(id))) throw new Error('Supply 1–50 valid article slugs or IDs');
  return [...new Set(identifiers)].map(identifier => {
    const matches = payload.posts.filter(post => post && (post.slug === identifier || post._id === identifier));
    if (matches.length !== 1) throw new Error('Article missing or ambiguous in local export: ' + identifier);
    const post = matches[0];
    if (post.noIndex === true || post.isDeleted === true || (post.status !== undefined && post.status !== 'published')) throw new Error('Article is not eligible for preview: ' + identifier);
    if (typeof post.title !== 'string' || post.title.length < 3 || post.title.length > 200 ||
        typeof post.content !== 'string' || post.content.length < 10 || post.content.length > 200000) throw new Error('Invalid article content: ' + identifier);
    const normalized = {
      _id: validId(post._id) ? post._id : identifier,
      slug: validId(post.slug) ? post.slug : identifier,
      title: post.title, content: post.content, excerpt: bounded(post.excerpt,300),
      seoTitle: bounded(post.seoTitle,70), seoDescription: bounded(post.seoDescription,160),
      author: { username: bounded(post.author?.username,100) || 'DevLog' },
      noIndex: true,
    };
    // The fixed offline shell permits no executable scripts or network subresources.
    const html = renderArticle(normalized,SHELL,ORIGIN,false);
    if (Buffer.byteLength(html)>3000000) throw new Error('Preview exceeds output limit');
    return { identifier, html };
  });
}
async function main(args = process.argv.slice(2)) {
  const [file,...identifiers] = args;
  if (!file) throw new Error('Usage: npm run prerender:articles -- /path/to/export.json article-slug-or-id');
  const handle = await fs.open(file,'r');
  let payload;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Export must be a local file no larger than 32 MiB');
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length-offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw new Error('Export changed while reading');
    payload = JSON.parse(bytes.subarray(0,offset).toString('utf8'));
  } finally { await handle.close(); }
  const snapshots = prepareSnapshots(payload,identifiers);
  const output = await fs.mkdtemp(path.join(process.cwd(),'prerender-preview-'));
  for (const {identifier,html} of snapshots) {
    await fs.writeFile(path.join(output,identifier+'.html'),html,{flag:'wx',mode:0o600});
  }
  console.log('Static preview export:',output);
}
if(require.main===module) main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={prepareSnapshots};
