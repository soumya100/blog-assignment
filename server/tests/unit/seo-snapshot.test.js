const { createShellCache } = require('../../src/services/shellCache');
const { prepareSnapshots } = require('../../src/scripts/prerenderArticles');

describe('SEO shell cache', () => {
  test('coalesces concurrent loads and caches resolved HTML until expiry', async () => {
    let time=0, resolve;
    const load=vi.fn(()=>new Promise(done=>{resolve=done;}));
    const cache=createShellCache({ttl:30,now:()=>time});
    const one=cache.get('prod',load);
    const two=cache.get('prod',load);
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
    resolve('<html>first</html>');
    expect(await Promise.all([one,two])).toEqual(['<html>first</html>','<html>first</html>']);
    time=29;
    expect(await cache.get('prod',load)).toBe('<html>first</html>');
    time=30;
    const next=vi.fn(async()=>'<html>second</html>');
    expect(await cache.get('prod',next)).toBe('<html>second</html>');
    expect(next).toHaveBeenCalledTimes(1);
  });
  test('failed concurrent loads are evicted and retryable',async()=>{
    const cache=createShellCache();
    const failure=new Error('Unavailable');
    const load=vi.fn(async()=>{throw failure;});
    const results=await Promise.allSettled([cache.get('prod',load),cache.get('prod',load)]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(results.every(result=>result.status==='rejected'&&result.reason===failure)).toBe(true);
    expect(await cache.get('prod',async()=>'<html>retry</html>')).toBe('<html>retry</html>');
  });
  test('production and staging cache keys are isolated',async()=>{
    const cache=createShellCache();
    expect(await cache.get('production',async()=> 'prod')).toBe('prod');
    expect(await cache.get('staging',async()=> 'stage')).toBe('stage');
  });
});
describe('Offline article previews',()=>{
  const article={_id:'fixture-id',slug:'fixture-article',title:'Local article',content:'## Heading\n\n<script>alert(1)</script>\n\n**Local content**',status:'published'};
  const payload=posts=>({format:'devlog-post-export-v1',posts});
  test('renders selected local article with noindex and restrictive CSP',()=>{
    const [result]=prepareSnapshots(payload([article]),['fixture-article']);
    expect(result.identifier).toBe('fixture-article');
    expect(result.html).toContain('<strong>Local content</strong>');
    expect(result.html).toContain('&lt;script&gt;');
    expect(result.html).not.toContain('<script>alert(1)</script>');
    expect(result.html).toContain('noindex');
    expect(result.html).toContain('Content-Security-Policy');
    expect(result.html).not.toContain('<script type="module"');
  });
  test('supports older exports by ID',()=>{
    const {slug,...old}=article;
    expect(prepareSnapshots(payload([old]),['fixture-id'])[0].identifier).toBe('fixture-id');
  });
  test.each(['../escape','missing','a/b'])('rejects unsafe or missing selection %s',id=>{
    expect(()=>prepareSnapshots(payload([article]),[id])).toThrow();
  });
  test.each([{status:'scheduled'},{isDeleted:true},{noIndex:true}])('rejects excluded article %j',patch=>{
    expect(()=>prepareSnapshots(payload([{...article,...patch}]),['fixture-id'])).toThrow();
  });
  test('rejects raw HTML and duplicate article matches',()=>{
    expect(()=>prepareSnapshots('<html>remote data</html>',['fixture-id'])).toThrow();
    expect(()=>prepareSnapshots(payload([article,article]),['fixture-id'])).toThrow();
  });
});
