const https=require('node:https');
const {EventEmitter}=require('node:events');
const {getPublicUploadUrl,verifyPublicDelivery}=require('../../src/services/publicImageDelivery');
const id='a'.repeat(36), cloud='test-cloud';
const asset={type:'upload',resource_type:'image',public_id:'blog-platform/'+id,format:'png',version:123};
asset.secure_url='https://res.cloudinary.com/'+cloud+'/image/upload/v123/'+asset.public_id+'.png';
describe('Public image delivery contract',()=>{
  afterEach(()=>vi.restoreAllMocks());
  test('accepts the original fixed-folder URL and dynamic-folder URL',()=>{
    expect(getPublicUploadUrl(asset,cloud,id)).toBe(asset.secure_url);
    const dynamic={...asset,public_id:id,secure_url:'https://res.cloudinary.com/test-cloud/image/upload/v123/'+id+'.png'};
    expect(getPublicUploadUrl(dynamic,cloud,id)).toBe(dynamic.secure_url);
  });
  test.each([{type:'authenticated'},{type:'private'},{resource_type:'raw'},{public_id:'another'},{format:'svg'},{secure_url:asset.secure_url+'?token=private'},{secure_url:asset.secure_url.replace('/upload/','/upload/s--signed--/')},{secure_url:'https://evil.test/file.png'}])('rejects invalid provider response %j',patch=>{
    expect(getPublicUploadUrl({...asset,...patch},cloud,id)).toBeNull();
  });
  test('never probes noncanonical destinations',async()=>{
    const mock=vi.spyOn(https,'request').mockImplementation(()=>{throw new Error('Unexpected request');});
    expect(await verifyPublicDelivery('https://evil.test/image.png')).toBe(false);
    expect(await verifyPublicDelivery(asset.secure_url+'?token=secret')).toBe(false);
    for(const bad of [asset.secure_url+'\n',asset.secure_url.replace('res.cloudinary.com','res.cloudinary.com.evil.test'),asset.secure_url.replace('/upload/','/upload/../'),asset.secure_url.replace('/v123/','/v123/%2f%2f')])expect(await verifyPublicDelivery(bad)).toBe(false);
    expect(mock).not.toHaveBeenCalled();
  });
  test('CDN network errors are not reported as a successful upload',async()=>{
    vi.spyOn(https,'request').mockImplementation(()=>{
      const req=new EventEmitter();
      req.end=()=>req.emit('error',new Error('network unavailable'));
      return req;
    });
    expect(await verifyPublicDelivery(asset.secure_url)).toBe(false);
  });
  test('probe uses fixed HTTPS authority, no credentials and closes response without reading it',async()=>{
    const destroy=vi.fn();
    const spy=vi.spyOn(https,'request').mockImplementation((options,callback)=>{
      const req=new EventEmitter();
      req.end=()=>callback(Object.assign(new EventEmitter(),{statusCode:206,headers:{'content-type':'image/png'},destroy}));
      return req;
    });
    expect(await verifyPublicDelivery(asset.secure_url)).toBe(true);
    expect(spy.mock.calls[0][0]).toMatchObject({protocol:'https:',hostname:'res.cloudinary.com',port:443,path:new URL(asset.secure_url).pathname,method:'GET',headers:{Range:'bytes=0-31',Accept:'image/*'}});
    expect(spy.mock.calls[0][0].headers).not.toHaveProperty('Authorization');
    expect(destroy).toHaveBeenCalledOnce();
  });
  test('redirect responses never cause another request',async()=>{
    const spy=vi.spyOn(https,'request').mockImplementation((options,callback)=>{
      const req=new EventEmitter();
      req.end=()=>callback(Object.assign(new EventEmitter(),{statusCode:302,headers:{location:'https://evil.test/', 'content-type':'image/png'},destroy:vi.fn()}));
      return req;
    });
    expect(await verifyPublicDelivery(asset.secure_url)).toBe(false);
    expect(spy).toHaveBeenCalledOnce();
  });
});
