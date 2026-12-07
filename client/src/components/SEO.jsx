import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const SITE_ORIGIN = 'https://devlog-client-rq1y.onrender.com';
const DEFAULT_DESCRIPTION = 'Practical software engineering articles, architecture guides and developer discussions.';
const PUBLIC_PAGES = new Set(['/', '/community', '/newsletter']);
const articlePath = /^\/posts\/[^/]+$/;

export function isPublicSeoPath(path) {
  return PUBLIC_PAGES.has(path) || (articlePath.test(path) && path !== '/posts/new');
}

export function safeSeoUrl(value, base = SITE_ORIGIN) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, base);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

// Single metadata writer. Route defaults prevent stale article metadata on navigation.
export default function SEO({
  title, description = DEFAULT_DESCRIPTION, image = '/social-card.png',
  type = 'website', canonicalUrl = '', canonicalPath, noIndex = false, article,
}) {
  const location = useLocation();
  const structured = JSON.stringify(article || null);
  useEffect(() => {
    const fullTitle = title ? title + ' | DevLog' : 'DevLog | Software Engineering Articles & Developer Insights';
    const indexable = window.location.origin === SITE_ORIGIN && isPublicSeoPath(location.pathname) &&
      !noIndex && !(location.pathname === '/' && location.search);
    const canonical = safeSeoUrl(canonicalUrl) || safeSeoUrl(canonicalPath || location.pathname);
    const imageOrigin = window.location.origin;
    const socialImage = safeSeoUrl(image, imageOrigin) || imageOrigin + '/social-card.png';
    const setMeta = (name, content, property = false) => {
      const attr = property ? 'property' : 'name';
      let element = document.querySelector('meta[' + attr + '="' + name + '"]');
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attr, name);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };
    document.title = fullTitle;
    setMeta('description', description);
    setMeta('robots', indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow');
    setMeta('og:title', fullTitle, true);
    setMeta('og:description', description, true);
    setMeta('og:type', type, true);
    setMeta('og:site_name', 'DevLog', true);
    setMeta('og:url', canonical, true);
    setMeta('og:image', socialImage, true);
    setMeta('og:image:alt', title || 'DevLog', true);
    for (const [name, value] of [['og:image:width','1200'], ['og:image:height','630']]) {
      if (socialImage.startsWith(imageOrigin + '/social/') || socialImage === imageOrigin + '/social-card.png') setMeta(name, value, true);
      else document.querySelector('meta[property="' + name + '"]')?.remove();
    }
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', fullTitle);
    setMeta('twitter:description', description);
    setMeta('twitter:image', socialImage);
    setMeta('twitter:image:alt', title || 'DevLog');
    let link = document.querySelector('link[rel="canonical"]');
    if (indexable && canonical) {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = canonical;
    } else { link?.remove(); }
    document.getElementById('devlog-structured-data')?.remove();
    if (indexable) {
      const post = JSON.parse(structured);
      const schema = post && type === 'article' ? {
        '@context': 'https://schema.org', '@type': 'BlogPosting',
        headline: post.title || title, description, image: [socialImage],
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
        ...(post.updatedAt ? { dateModified: post.updatedAt } : {}),
        ...(post.author ? { author: { '@type': 'Person', name: post.author } } : {}),
        publisher: { '@type': 'Organization', name: 'DevLog', logo: { '@type': 'ImageObject', url: SITE_ORIGIN + '/apple-touch-icon.png' } },
      } : location.pathname === '/' ? {
        '@context': 'https://schema.org', '@type': 'WebSite', name: 'DevLog', url: SITE_ORIGIN + '/', description: DEFAULT_DESCRIPTION,
      } : null;
      if (schema) {
        const script = document.createElement('script');
        script.id = 'devlog-structured-data';
        script.type = 'application/ld+json';
        script.textContent = JSON.stringify(schema);
        document.head.appendChild(script);
      }
    }
  }, [title, description, image, type, canonicalUrl, canonicalPath, noIndex, structured, location.pathname, location.search]);
  return null;
}

export function RouteSEO() {
  const { pathname } = useLocation();
  // These pages supply their own metadata (including the article loading/error states).
  if (pathname === '/' || pathname === '/login' || pathname === '/register' ||
      (articlePath.test(pathname) && pathname !== '/posts/new')) return null;
  const publicTitle = pathname === '/community' ? 'Developer Community' : pathname === '/newsletter' ? 'Engineering Newsletter' : null;
  return <SEO title={publicTitle || 'DevLog'} noIndex={!publicTitle} />;
}
