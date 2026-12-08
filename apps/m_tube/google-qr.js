'use strict';
// QR Model 2, Version 5-L, byte encoding, mask 0. Only HTTPS Google device URLs.
// 108 data codewords + 26 Reed-Solomon codewords, one block (ISO QR v5-L).
const N=37;
function encode(url){
 if(typeof url!=='string'||url.length>106||!/^https:\/\/(?:www\.google\.com|google\.com|accounts\.google\.com)\/(?:device|o\/oauth2\/device\/usercode)(?:[?#][\x21-\x7e]*)?$/.test(url))return null;
 const bits=[];function add(v,n){for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1);}
 const bytes=Buffer.from(url,'utf8');if(bytes.length>106)return null;
 add(4,4);add(bytes.length,8);for(const v of bytes)add(v,8);
 add(0,Math.min(4,864-bits.length));while(bits.length%8)bits.push(0);
 const d=[];for(let i=0;i<bits.length;i+=8)d.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 for(let k=0;d.length<108;k++)d.push(k%2?17:236);
 function mul(a,b){let r=0;while(b){if(b&1)r^=a;b>>>=1;a<<=1;if(a&256)a^=285;}return r;}
 let gen=[1],root=1;
 for(let i=0;i<26;i++){const next=new Array(gen.length+1).fill(0);gen.forEach((v,j)=>{next[j]^=v;next[j+1]^=mul(v,root);});gen=next;root=mul(root,2);}
 const ecc=new Array(26).fill(0);
 for(const v of d){const f=v^ecc.shift();ecc.push(0);for(let i=0;i<26;i++)ecc[i]^=mul(gen[i+1],f);}
 const data=d.concat(ecc),m=Array.from({length:N},()=>Array(N).fill(null));
 function set(x,y,v){if(x>=0&&y>=0&&x<N&&y<N)m[y][x]=v?1:0;}
 for(const [cx,cy] of [[3,3],[N-4,3],[3,N-4]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const r=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,r!==2&&r!==4);}
 for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(30+x,30+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 // L, mask 0, format code 0x77c4; reserve both copies before data.
 const fmt=0x77c4,bit=i=>(fmt>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(N-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,N-15+i,bit(i));set(8,N-8,1);
 let pos=0,up=true;for(let r=N-1;r>=1;r-=2){if(r===6)r=5;for(let j=0;j<N;j++){const y=up?N-1-j:j;for(let k=0;k<2;k++){const x=r-k;if(m[y][x]!==null)continue;const v=pos<data.length*8?(data[pos>>>3]>>>(7-pos%8))&1:0;set(x,y,v^((x+y)%2===0?1:0));pos++;}}up=!up;}
 if(pos!==1079)throw Error('QR geometry');return m;
}
function draw(cv,url,x,y,size){const m=encode(url);if(!m)return false;const cell=Math.floor(size/(N+8));if(cell<2)return false;const s=cell*(N+8),ox=Math.round(x+(size-s)/2),oy=Math.round(y+(size-s)/2);cv.fillRect(ox,oy,s,s,'#ffffff');for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(m[r][c])cv.fillRect(ox+(c+4)*cell,oy+(r+4)*cell,cell,cell,'#000000');return true;}
module.exports={encode,draw};
