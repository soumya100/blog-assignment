# DevLog technical SEO deployment checklist

Production canonical host: https://devlog-client-rq1y.onrender.com. This intentionally pins the current production hostname; update the build, frontend SEO constant, robots.txt and CLIENT_URL together before moving to a custom domain.

## Render configuration
After the backend and frontend from this change are deployed, open the existing production static site's Redirects/Rewrites tab. Add a **Rewrite** with source `/sitemap.xml` and destination `https://blog-assignment-ds1d.onrender.com/api/v1/sitemap.xml`, ABOVE the existing `/* -> /index.html` fallback. The repository Blueprint has the rule, but existing manually configured services do not necessarily auto-sync it. The old static sitemap has been removed to prevent overriding the dynamic rewrite. No new services are necessary.

Verify `/robots.txt`, `/sitemap.xml`, `/favicon-48.png`, `/apple-touch-icon.png`, `/social-card.png`, and `/api/v1/rss.xml` on the production frontend. The sitemap must be actual XML, not the SPA HTML shell. If the root rewrite has not been installed yet, the same-origin `/api/v1/sitemap.xml` can be submitted directly in Search Console. Sitemap URLs include published, non-deleted, indexable canonical posts only. At 49,997 article URLs, add paginated sitemap files and a sitemap index before exceeding the sitemap protocol limit.

Render supplies RENDER_EXTERNAL_URL at build time. Only the exact production host produces indexable HTML and production robots.txt; all other builds disallow crawling and include noindex. The staging Blueprint adds an X-Robots-Tag header; for existing staging sites apply it manually. Robots.txt is not an authorization mechanism. If a staging URL is already indexed, use authentication or permit the crawler to see noindex until it is removed.

## Search Console and validation
Verify the production URL-prefix property in Google Search Console (ownership verification must be done by the owner). Submit the root sitemap, inspect a published slug URL, request indexing for important pages, and monitor coverage and Core Web Vitals. Use Rich Results Test on a rendered article. Do not submit staging, login, register or editing routes. Recheck canonical slugs, noindex posts, scheduled posts and deleted posts.

## Limitations
The interactive frontend remains a React SPA. Public article SSR and social metadata become available after applying the rollout below. No search ranking or indexing is guaranteed. No Search Console account or live deployment configuration was modified by this PR.

## Server-rendered article rollout (incremental SSR)

Both the static app and backend must be deployed before enabling these ordered production frontend rewrites:

| Source | Destination |
| --- | --- |
| /posts/new | /index.html |
| /posts/:id | https://blog-assignment-ds1d.onrender.com/render/articles/:id |
| /social/:id | https://blog-assignment-ds1d.onrender.com/render/social/:id |

Place them before the catch-all, retain existing /api/* and sitemap rules. Render placeholders match a single path component; /posts/:id/edit continues to the SPA. On staging use the corresponding isolated API for the article and social rules and keep noindex. Verify with direct GET (no JS), a normal browser, logged-in owner of scheduled content, anonymous scheduled/deleted access, social PNG and HTTP status propagation. Roll back the article rewrite if the shell cannot load. The backend fetches only its explicitly approved static site's index.html, caches it 30 seconds, and reuses that site's deployed asset names. It forwards no credentials. It emits 503 on shell failure. The article renderer produces public HTML with escaped text, canonical/OG/JSON-LD metadata and no client JS requirement for reading. The existing React app mounts over this HTML; this is not React hydration or full-app SSR. Private pages stay CSR. The backend checks the database for public eligibility on every request and reuses bounded immutable HTML snapshots by full content/template fingerprint. No CDN persistence of article HTML is enabled; verify no-store propagation. For offline static previews, download your own published article JSON using DevLog Import/Export, then run `cd server && npm run prerender:articles -- /path/to/devlog-articles-export.json article-slug-or-id`. Old JSON exports without slugs can use their `_id`. The command renders selected local data using the escaped Markdown renderer and a fixed noindex offline shell that blocks scripts and remote subresources. It does not download HTML or contact production. Local exports are point-in-time copies and cannot confirm current publication state. Never publish these files to a CDN; delete them when no longer needed.

## Google ownership verification
In Search Console add a URL-prefix property for https://devlog-client-rq1y.onrender.com/. Choose HTML tag and copy only the content value, not the whole tag. Set GOOGLE_SITE_VERIFICATION on the production frontend Render Environment page and rebuild. It is a public verification token, not an API key. The build injects it in the initial head only on the exact production origin. View page source to confirm, then click Verify and submit sitemap.xml. Leave the token in place. Actual ownership verification requires the owner account.
