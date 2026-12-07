// Export immutable public HTML snapshots for offline inspection, not CDN publishing.
// Explicit slug selection; fetch only the approved production article renderer.
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = 'https://blog-assignment-ds1d.onrender.com';
async function main() {
  const slugs = [...new Set(process.argv.slice(2))];
  if (!slugs.length || slugs.length > 50 || slugs.some(s => !/^[a-zA-Z0-9_-]{1,220}$/.test(s))) throw new Error('Supply 1–50 valid article slugs');
  const output = await fs.mkdtemp(path.join(process.cwd(),'prerender-preview-'));
  for (const slug of slugs) {
    const response = await fetch(origin + '/render/articles/' + encodeURIComponent(slug), { redirect:'error',signal:AbortSignal.timeout(15000) });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || response.headers.get('x-robots-tag')?.includes('noindex')) throw new Error('Article is not eligible for export: '+slug);
    const html=await response.text();
    if (!html.includes('data-server-rendered="article"') || Buffer.byteLength(html)>3000000) throw new Error('Invalid article snapshot');
    // Slug is strictly validated and the output directory is freshly created.
    await fs.writeFile(path.join(output,slug+'.html'),html,{flag:'wx'});
  }
  console.log('Static preview export:',output);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
