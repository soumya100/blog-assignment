const request = require('supertest');
const app = require('../../src/app');
const User = require('../../src/models/User');
const Post = require('../../src/models/Post');
const env = require('../../src/config/env');
const { renderArticle, renderMarkdown } = require('../../src/services/articleRenderer');
const { renderSocialPng } = require('../../src/services/socialPreview');
const PROD='https://devlog-client-rq1y.onrender.com';
const STAGING='https://devlog-staging-client-c6u8-c6u8.onrender.com';
const SHELL='<!doctype html><html><head><title>DevLog</title><meta name="robots" content="index, follow"><meta property="og:title" content="DevLog"><script type="module" src="/assets/js/main-fixture.js"></script></head><body><div id="root"></div></body></html>';
describe('Public article SEO rendering',()=>{
  let saved, publicPost, scheduled, deleted, hidden;
  beforeEach(async()=>{
    saved={CLIENT_URL:env.CLIENT_URL,STAGING_MODE:env.STAGING_MODE};
    Object.assign(env,{CLIENT_URL:PROD,STAGING_MODE:false});
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(SHELL,{headers:{'content-type':'text/html'}})));
    const author=await User.create({username:'ssr_author',email:'ssr@example.invalid',password:'Password123!'});
    const base={title:'SSR technical article',content:'## Technical heading\n\nA readable **article body** with source content.',author:author._id};
    [publicPost,scheduled,deleted,hidden]=await Post.create([
      {...base,slug:'public-ssr'},
      {...base,slug:'scheduled-ssr',content:'PRIVATE SCHEDULED CONTENT',status:'scheduled',publishedAt:null},
      {...base,slug:'deleted-ssr',content:'PRIVATE DELETED CONTENT',isDeleted:true},
      {...base,slug:'hidden-ssr',noIndex:true}
    ]);
  });
  afterEach(()=>{Object.assign(env,saved);vi.unstubAllGlobals();});
  test('initial HTML includes article body, canonical, metadata, JSON-LD and existing client bundle',async()=>{
    const res=await request(app).get('/render/articles/'+publicPost.slug);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['cache-control']).toContain('no-store');
    for(const fragment of ['data-server-rendered="article"','<h2 id="technical-heading">Technical heading</h2>','<strong>article body</strong>','BlogPosting',PROD+'/posts/public-ssr',PROD+'/social/'+publicPost._id,'/assets/js/main-fixture.js'])expect(res.text).toContain(fragment);
    expect(res.text.match(/<title>/g)).toHaveLength(1);
    expect(res.text).not.toContain('noindex');
  });
  test('updates and unpublishing invalidate previously rendered snapshots',async()=>{
    const url='/render/articles/'+publicPost.slug;
    expect((await request(app).get(url)).status).toBe(200);
    await Post.updateOne({_id:publicPost._id},{$set:{content:'Updated public body for rendering.'}});
    expect((await request(app).get(url)).text).toContain('Updated public body');
    await Post.updateOne({_id:publicPost._id},{$set:{isDeleted:true}});
    const removed=await request(app).get(url);
    expect(removed.status).toBe(404);
    expect(removed.text).not.toContain('Updated public body');
    expect(removed.headers['x-robots-tag']).toContain('noindex');
  });
  test('scheduled, deleted and unknown articles never leak content into HTML or social cards',async()=>{
    for(const item of [scheduled,deleted]){
      const page=await request(app).get('/render/articles/'+item.slug);
      expect(page.status).toBe(404);expect(page.text).not.toContain(item.content);
      expect((await request(app).get('/render/social/'+item._id)).status).toBe(404);
    }
    expect((await request(app).get('/render/articles/not-found')).status).toBe(404);
  });
  test('noindex and staging pages remain excluded',async()=>{
    const excluded=await request(app).get('/render/articles/'+hidden.slug);
    expect(excluded.status).toBe(200);
    expect(excluded.headers['x-robots-tag']).toContain('noindex');
    expect(excluded.text).not.toContain('BlogPosting');
    Object.assign(env,{CLIENT_URL:STAGING,STAGING_MODE:true});
    const stage=await request(app).get('/render/articles/'+publicPost.slug);
    expect(stage.status).toBe(200);expect(stage.headers['x-robots-tag']).toContain('noindex');
  });
  test('social endpoint returns a genuine article-specific 1200x630 PNG',async()=>{
    const response=await request(app).get('/render/social/'+publicPost._id);
    expect(response.status).toBe(200);expect(response.headers['content-type']).toContain('image/png');
    expect(response.body.subarray(0,8)).toEqual(Buffer.from([137,80,78,71,13,10,26,10]));
    expect(response.body.readUInt32BE(16)).toBe(1200);expect(response.body.readUInt32BE(20)).toBe(630);
    expect(renderSocialPng({title:'Different article'})).not.toEqual(renderSocialPng({title:'Original article'}));
  });
  test('renderer escapes HTML, script terminators, and unsafe URLs',()=>{
    const bad={_id:'fixture',slug:'fixture',title:'</script><script>alert(1)</script>',content:'<img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1))',coverImage:'javascript:alert(1)'};
    const result=renderArticle(bad,SHELL,PROD,true);
    expect(result).not.toContain('<script>alert(1)</script>');
    expect(result).not.toContain('<img src=x');
    expect(result).not.toContain('href="javascript:');
    expect(result).toContain('&lt;img');
    expect(result).toContain('\\u003c/script\\u003e');
  });
  test('Markdown renders headings, tables, quotes, lists and fenced code safely',()=>{
    const html=renderMarkdown('# Heading\n\n- One\n- Two\n\n> Quote\n\n| A | B |\n| --- | --- |\n| <x> | Value |\n\n```js\nconst x = "<";\n```',PROD);
    for(const x of ['<h1','<ul>','<blockquote>','<table>','&lt;x&gt;','<pre><code>'])expect(html).toContain(x);
  });
});
