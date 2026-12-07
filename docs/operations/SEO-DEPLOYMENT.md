# DevLog technical SEO deployment checklist

Production canonical host: https://devlog-client-rq1y.onrender.com. This intentionally pins the current production hostname; update the build, frontend SEO constant, robots.txt and CLIENT_URL together before moving to a custom domain.

## Render configuration
After the backend and frontend from this change are deployed, open the existing production static site's Redirects/Rewrites tab. Add a **Rewrite** with source `/sitemap.xml` and destination `https://blog-assignment-ds1d.onrender.com/api/v1/sitemap.xml`, ABOVE the existing `/* -> /index.html` fallback. The repository Blueprint has the rule, but existing manually configured services do not necessarily auto-sync it. The old static sitemap has been removed to prevent overriding the dynamic rewrite. No new services are necessary.

Verify `/robots.txt`, `/sitemap.xml`, `/favicon-48.png`, `/apple-touch-icon.png`, `/social-card.png`, and `/api/v1/rss.xml` on the production frontend. The sitemap must be actual XML, not the SPA HTML shell. If the root rewrite has not been installed yet, the same-origin `/api/v1/sitemap.xml` can be submitted directly in Search Console. Sitemap URLs include published, non-deleted, indexable canonical posts only. At 49,997 article URLs, add paginated sitemap files and a sitemap index before exceeding the sitemap protocol limit.

Render supplies RENDER_EXTERNAL_URL at build time. Only the exact production host produces indexable HTML and production robots.txt; all other builds disallow crawling and include noindex. The staging Blueprint adds an X-Robots-Tag header; for existing staging sites apply it manually. Robots.txt is not an authorization mechanism. If a staging URL is already indexed, use authentication or permit the crawler to see noindex until it is removed.

## Search Console and validation
Verify the production URL-prefix property in Google Search Console (ownership verification must be done by the owner). Submit the root sitemap, inspect a published slug URL, request indexing for important pages, and monitor coverage and Core Web Vitals. Use Rich Results Test on a rendered article. Do not submit staging, login, register or editing routes. Recheck canonical slugs, noindex posts, scheduled posts and deleted posts.

## Limitations
The frontend is still a React SPA. Google can render JavaScript, but per-article metadata and BlogPosting JSON-LD are client-side; social crawlers that do not run JavaScript receive the generic site card. True per-article initial HTML and real 404 responses require SSR or prerendering with deployment routing changes. No search ranking or indexing is guaranteed. No Search Console account or live deployment configuration was modified by this PR.
