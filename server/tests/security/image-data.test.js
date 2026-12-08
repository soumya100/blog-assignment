const {parseImageData,ImageValidationError}=require('../../src/services/imageData');
const {uploadImage}=require('../../src/controllers/uploadController');
const png=Buffer.from([137,80,78,71,13,10,26,10]);
const data=(type,bytes)=>'data:'+type+';base64,'+bytes.toString('base64');

describe('Upload validation before storage',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  test.each([
    ['image/jpeg',Buffer.from([255,216,255]),'.jpg'],
    ['image/png',png,'.png'],
    ['image/webp',Buffer.from('RIFF0000WEBP'),'.webp'],
    ['image/gif',Buffer.from('GIF89a'),'.gif'],
  ])('parses %s only with matching magic bytes',(type,bytes,extension)=>{
    expect(parseImageData(data(type,bytes))).toEqual({buffer:bytes,mimeType:type,extension});
  });
  test.each([
    [null,400],
    [{},400],
    ['data:image/svg+xml;base64,PHN2Zz4=',415],
    ['data:image/png;base64,!',415],
    ['data:image/png;base64,A',413],
    ['data:image/png;base64,'+png.toString('base64')+'\n',415],
    ['data:image/png;base64,'+png.toString('base64').replace(/=+$/,''),415],
    [data('image/jpeg',png),415],
    [data('image/png',Buffer.concat([png,Buffer.alloc(5*1024*1024)])),413],
  ])('rejects invalid input before storage (case %#)',async(value,status)=>{
    try { parseImageData(value); throw new Error('Expected validation failure'); }
    catch(error){ expect(error).toBeInstanceOf(ImageValidationError); expect(error.statusCode).toBe(status); }
    const fetchMock=vi.fn();vi.stubGlobal('fetch',fetchMock);
    const res={statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
    const next=vi.fn();
    await uploadImage({body:{dataUrl:value}},res,next);
    expect(res.statusCode).toBe(status);
    expect(res.body.success).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
