const {getPublicUploadUrl,verifyPublicDelivery}=require('../../src/services/publicImageDelivery');
const id='a'.repeat(36), cloud='test-cloud';
const asset={type:'upload',resource_type:'image',public_id:'blog-platform/'+id,format:'png',version:123};
asset.secure_url='https://res.cloudinary.com/'+cloud+'/image/upload/v123/'+asset.public_id+'.png';
describe('Public image delivery contract',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  test('accepts the original fixed-folder URL and dynamic-folder URL',()=>{
    expect(getPublicUploadUrl(asset,cloud,id)).toBe(asset.secure_url);
    const dynamic={...asset,public_id:id,secure_url:'https://res.cloudinary.com/test-cloud/image/upload/v123/'+id+'.png'};
    expect(getPublicUploadUrl(dynamic,cloud,id)).toBe(dynamic.secure_url);
  });
  test.each([{type:'authenticated'},{type:'private'},{resource_type:'raw'},{public_id:'another'},{format:'svg'},{secure_url:asset.secure_url+'?token=private'},{secure_url:asset.secure_url.replace('/upload/','/upload/s--signed--/')},{secure_url:'https://evil.test/file.png'}])('rejects invalid provider response %j',patch=>{
    expect(getPublicUploadUrl({...asset,...patch},cloud,id)).toBeNull();
  });
  test('never probes noncanonical destinations',async()=>{
    const mock=vi.fn();vi.stubGlobal('fetch',mock);
    expect(await verifyPublicDelivery('https://evil.test/image.png')).toBe(false);
    expect(await verifyPublicDelivery(asset.secure_url+'?token=secret')).toBe(false);
    expect(mock).not.toHaveBeenCalled();
  });
  test('CDN network errors are not reported as a successful upload',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('network unavailable')));
    expect(await verifyPublicDelivery(asset.secure_url)).toBe(false);
  });
});
