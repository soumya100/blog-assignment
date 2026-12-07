const crypto = require('node:crypto');

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = (value, origin) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const u = new URL(value, origin);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    u.hash = '';
    return u.href;
  } catch { return null; }
};
const plain = value => String(value || '').replace(/[#*~`\[\]]/g, '').replace(/\s+/g, ' ').trim();
const jsonScript = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
const inline = (value, origin) => {
  const pattern = /(!\[[^\]]*\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  return value.split(pattern).map(part => {
    const image = part.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/);
    if (image && safeUrl(image[2], origin)) return '<img src="' + escapeHtml(safeUrl(image[2], origin)) + '" alt="' + escapeHtml(image[1]) + '" loading="lazy" referrerpolicy="no-referrer" style="max-width:100%;height:auto">';
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link && safeUrl(link[2], origin)) return '<a href="' + escapeHtml(safeUrl(link[2], origin)) + '" rel="noopener noreferrer">' + escapeHtml(link[1]) + '</a>';
    for (const [marker, tag] of [['**','strong'],['~~','del'],['*','em'],['`','code']]) {
      if (part.startsWith(marker) && part.endsWith(marker) && part.length > marker.length * 2) return '<' + tag + '>' + escapeHtml(part.slice(marker.length,-marker.length)) + '</' + tag + '>';
    }
    return escapeHtml(part);
  }).join('');
};

function renderMarkdown(content, origin) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let paragraph = [], list = [], kind = 'ul', code = [], fenced = false;
  const flush = () => {
    if (paragraph.length) blocks.push('<p>' + inline(paragraph.join(' '), origin) + '</p>');
    if (list.length) blocks.push('<' + kind + '>' + list.map(item => '<li>' + inline(item, origin) + '</li>').join('') + '</' + kind + '>');
    paragraph = []; list = [];
  };
  const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      flush();
      if (fenced) { blocks.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>'); code = []; }
      fenced = !fenced; continue;
    }
    if (fenced) { code.push(line); continue; }
    if (line.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1] || '')) {
      flush(); const start = i; const headers = cells(line); const rows = []; i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(cells(lines[i])); i++; }
      i--;
      // Bound table expansion even for adversarially wide, ragged Markdown.
      if (headers.length * Math.max(1, rows.length) > 10000) {
        blocks.push('<pre><code>' + escapeHtml(lines.slice(start, i+1).join('\n')) + '</code></pre>');
        continue;
      }
      blocks.push('<div class="markdown-table-wrap"><table><thead><tr>' + headers.map(x => '<th>' + inline(x, origin) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(row => '<tr>' + headers.map((_, j) => '<td>' + inline(row[j] || '', origin) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
    if (heading) {
      flush(); const tag = 'h' + heading[1].length;
      const id = heading[2].toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
      blocks.push('<' + tag + ' id="' + escapeHtml(id) + '">' + inline(heading[2], origin) + '</' + tag + '>');
    } else if (bullet || ordered) {
      const nextKind = ordered ? 'ol' : 'ul';
      if (paragraph.length || (list.length && nextKind !== kind)) flush();
      kind = nextKind; list.push((bullet || ordered)[1]);
    } else if (/^>\s?/.test(line)) { flush(); blocks.push('<blockquote>' + inline(line.replace(/^>\s?/, ''), origin) + '</blockquote>'); }
    else if (/^---+$/.test(line.trim())) { flush(); blocks.push('<hr>'); }
    else if (!line.trim()) flush();
    else { if (list.length) flush(); paragraph.push(line.trim()); }
  }
  flush();
  if (fenced) blocks.push('<pre><code>' + escapeHtml(code.join('\n')) + '</code></pre>');
  return blocks.join('\n');
}

const metadata = (post, origin) => {
  const canonicalPath = origin + '/posts/' + encodeURIComponent(post.slug);
  const canonical = safeUrl(post.canonicalUrl, origin) || canonicalPath;
  const image = origin + '/social/' + encodeURIComponent(String(post._id));
  return { title: (post.seoTitle || post.title) + ' | DevLog',
    description: (post.seoDescription || post.excerpt || plain(post.content)).slice(0, 160),
    canonical, image, noIndex: Boolean(post.noIndex), author: post.author?.username || 'DevLog',
    publishedAt: post.publishedAt || post.createdAt, updatedAt: post.updatedAt };
};
const snapshotKey = (post, shell, origin, indexable) => crypto.createHash('sha256').update(JSON.stringify([post, shell, origin, indexable])).digest('hex');

function renderArticle(post, shell, origin, indexable) {
  const m = metadata(post, origin);
  const allowed = indexable && !m.noIndex;
  const meta = (attr, name, value) => '<meta ' + attr + '="' + name + '" content="' + escapeHtml(value) + '">';
  const title = '<title>' + escapeHtml(m.title) + '</title>';
  const tags = [
    title, meta('name','description',m.description), meta('name','robots', allowed ? 'index, follow, max-image-preview:large' : 'noindex, follow'),
    meta('property','og:type','article'), meta('property','og:site_name','DevLog'), meta('property','og:title',m.title),
    meta('property','og:description',m.description), meta('property','og:url',m.canonical), meta('property','og:image',m.image),
    meta('property','og:image:width','1200'), meta('property','og:image:height','630'), meta('property','og:image:alt',post.title),
    meta('name','twitter:card','summary_large_image'), meta('name','twitter:title',m.title), meta('name','twitter:description',m.description),
    meta('name','twitter:image',m.image), meta('name','twitter:image:alt',post.title),
  ];
  if (allowed) {
    tags.push('<link rel="canonical" href="' + escapeHtml(m.canonical) + '">');
    tags.push('<script type="application/ld+json" id="devlog-structured-data">' + jsonScript({
      '@context':'https://schema.org','@type':'BlogPosting',headline:post.title,description:m.description,image:[m.image],
      mainEntityOfPage:{'@type':'WebPage','@id':m.canonical},author:{'@type':'Person',name:m.author},
      datePublished:m.publishedAt,dateModified:m.updatedAt,publisher:{'@type':'Organization',name:'DevLog',logo:{'@type':'ImageObject',url:origin+'/apple-touch-icon.png'}}
    }) + '</script>');
  }
  const cover = safeUrl(post.coverImage, origin);
  const article = '<main class="container article-reading-page" style="max-width:820px;padding-top:2.5rem"><a href="/">Back to all articles</a><article><h1 class="article-reading-title">' + escapeHtml(post.title) + '</h1><p>' + escapeHtml(m.author) + '</p>' +
    (cover ? '<img src="' + escapeHtml(cover) + '" alt="' + escapeHtml(post.title) + '" style="max-width:100%;height:auto">' : '') +
    (post.excerpt ? '<p class="article-excerpt">' + escapeHtml(post.excerpt) + '</p>' : '') +
    '<section class="published-article-body" style="font-size:1.125rem;line-height:1.8"><div class="markdown-content">' + renderMarkdown(post.content, origin) + '</div></section></article></main>';
  const clean = shell.replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']+)["']|property=["']og:[^"']+["'])[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '');
  if (!clean.includes('<div id="root"></div>') || !clean.includes('</head>')) throw new Error('Invalid frontend HTML shell');
  return clean.replace('</head>', () => tags.join('\n') + '\n</head>').replace('<div id="root"></div>', () => '<div id="root" data-server-rendered="article">' + article + '</div>');
}
module.exports = { escapeHtml, safeUrl, renderMarkdown, renderArticle, snapshotKey, metadata };
