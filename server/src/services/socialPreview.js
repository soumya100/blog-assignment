const zlib = require('node:zlib');
// Dependency-free deterministic PNG: 1200x630, title and author, no remote image fetch.
const FONT = {
 A:'0E11111F111111',B:'1E11111E11111E',C:'0F10101010100F',D:'1E11111111111E',E:'1F10101E10101F',F:'1F10101E101010',G:'0F10101711110F',H:'1111111F111111',I:'1F04040404041F',J:'0702020212120C',K:'11121418141211',L:'1010101010101F',M:'111B1515111111',N:'11191513111111',O:'0E11111111110E',P:'1E11111E101010',Q:'0E11111115120D',R:'1E11111E141211',S:'0F10100E01011E',T:'1F040404040404',U:'1111111111110E',V:'11111111110A04',W:'11111115151B11',X:'11110A040A1111',Y:'11110A04040404',Z:'1F01020408101F',
 '0':'0E11131519110E','1':'040C040404040E','2':'0E11010204081F','3':'1E01010601011E','4':'02060A121F0202','5':'1F10101E01011E','6':'0E10101E11110E','7':'1F010204080808','8':'0E11110E11110E','9':'0E11110F01010E','-':'0000001F000000',':':'000C0C000C0C00','.':'00000000000C0C','/':'01010204081010','?':'0E110102040004','&':'0C12140C15120D','+':'0004041F040400',' ':'00000000000000'
};
const crc32 = bytes => { let c=0xffffffff; for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0; };
function chunk(name, data) {
  const head=Buffer.from(name); const n=Buffer.alloc(4), crc=Buffer.alloc(4); n.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([head,data]))); return Buffer.concat([n,head,data,crc]);
}
function renderSocialPng(post) {
  const w=1200,h=630, stride=w*3+1, raw=Buffer.alloc(stride*h);
  const rect=(x,y,width,height,c)=>{for(let yy=Math.max(0,y);yy<Math.min(h,y+height);yy++)for(let xx=Math.max(0,x);xx<Math.min(w,x+width);xx++){const i=yy*stride+1+xx*3;raw[i]=c[0];raw[i+1]=c[1];raw[i+2]=c[2];}};
  const text=(s,x,y,scale,color)=>{let offset=x;for(const c of s){const g=FONT[c]||FONT['?'];for(let row=0;row<7;row++){const bits=parseInt(g.slice(row*2,row*2+2),16);for(let col=0;col<5;col++)if(bits&(16>>col))rect(offset+col*scale,y+row*scale,scale,scale,color);}offset+=6*scale;}};
  const clean=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 &+/:.?-]/g,' ').replace(/\s+/g,' ').trim();
  rect(0,0,w,h,[15,23,42]);rect(0,0,20,h,[59,130,246]);rect(68,62,108,8,[99,102,241]);
  text('DEVLOG',68,92,7,[147,197,253]);
  const source=clean(post.title)||'TECHNICAL ARTICLE';
  const words=source.match(/.{1,24}(?:\s|$)|.{1,24}/g)||[source];
  const lines=words.slice(0,4).map(s=>s.trim());
  if(words.length>4)lines[3]=lines[3].slice(0,21)+'...';
  lines.forEach((line,i)=>text(line,68,195+i*79,7,[248,250,252]));
  rect(68,540,1064,2,[51,65,85]);text(('BY '+(clean(post.author?.username)||'DEVLOG')).slice(0,50),68,566,4,[148,163,184]);
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
module.exports = { renderSocialPng };
