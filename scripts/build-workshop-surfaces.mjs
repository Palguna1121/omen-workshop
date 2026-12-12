// Run with: node scripts/build-workshop-surfaces.mjs
// No asset imports. Height, wear and pore fields are sampled in tile space.
// R and B encode signed tangent slopes; G is the independent roughness field.
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const folder = new URL("../public/textures/workshop/", import.meta.url);
await mkdir(folder, { recursive: true });
sharp.concurrency(2);
const size = 4096;
const pixels = Buffer.alloc(size*size*3);
const tau = Math.PI*2;
const clamp = x => x<0 ? 0 : x>1 ? 1 : x;
const smooth = x => clamp(x)**2*(3-2*clamp(x));
const frac = x => x-Math.floor(x);
const edge = x => .5-Math.abs(frac(x)-.5);
const mix = (a,b,k) => a+(b-a)*k;

let seed=135491;
const noiseTable = Float32Array.from({length:256*256}, () => {
  seed = (Math.imul(1664525,seed)+1013904223)>>>0;
  return seed/4294967296-.5;
});
function noise(u,v,n,m=n) {
  const x=u*n, y=v*m, a=Math.floor(x), b=Math.floor(y);
  const q=smooth(x-a), t=smooth(y-b);
  const x0=a%256, x1=((a+1)%n)%256, y0=(b%256)*256, y1=(((b+1)%m)%256)*256;
  return mix(mix(noiseTable[x0+y0],noiseTable[x1+y0],q),
    mix(noiseTable[x0+y1],noiseTable[x1+y1],q),t);
}

const cuts = [.68,.245,.523,.78,.45,.851,.334,.593];
function panel(x,y,n,kind) {
  // Padding is the opposite side of the tile, so the mip chain wraps cleanly.
  const gutter=n/64, width=n-2*gutter;
  const h = new Float32Array(width*width);
  const gritGain=kind==="plaster"?.13:.08;
  for (let j=0;j<width;j++) for (let i=0;i<width;i++) {
    const u=(i+.5)/width, v=(j+.5)/width;
    const mist=noise(u,v,6), medium=noise(u,v,24), grain=noise(u,v,93);
    const grit=noise(u,v,288)+.45*noise(u,v,571);
    let height=mist*.32+medium*.13+grain*.055+grit*gritGain;
    let roughness=.51+mist*.31+medium*.12+grain*.062;
    if (kind==="paving") {
      const row=Math.floor(v*5), cols=row%2 ? 5 : 4;
      const rowX=frac(u*cols+.5*(row%2)), rowY=frac(v*5);
      const dx=(.5-Math.abs(rowX-.5))/cols, dy=(.5-Math.abs(rowY-.5))/5;
      const corner=Math.max(0,.018-dx)*Math.max(0,.018-dy)*22;
      const d=Math.min(dx,dy)-corner+.0022*grain+.0012*grit;
      const joint=smooth((d-.004)/.009);
      const pit=smooth((-grit-.36)*5);
      const damp=smooth((-mist-medium*.44+.09)*3.9);
      height += 1.37*joint-.053*pit+(1-damp)*.059*grain;
      roughness = .59+.19*medium+.084*grain+.13*pit-.33*damp+.39*(1-joint);
    } else if (kind==="timber"||kind==="oak") {
      const board=Math.floor(u*8), seam=cuts[board];
      const dx=frac(u*8)-.47, dy=frac(v-seam-.28)-.5;
      const oval=dx*dx+dy*dy*34;
      const knot=Math.exp(-13*oval);
      const wave=u+.0017*Math.sin(tau*3*v)+.012*noise(u,v,17,3)-.03*dx*knot;
      const rings=Math.sin(tau*(91*wave+.26*Math.sin(151*wave)+3.6*knot));
      const veins=Math.sin(tau*(253*wave+.4*noise(u,v,63,5)));
      const split=noise(u,v,408,13);
      const join=kind==="timber" ? 1-smooth((Math.min(edge((u-.0029)*8)/8,edge(v-seam-.0029))-.0013)/.0024) : 0;
      height=.047*rings+.017*veins+.085*split+.016*grit-.147*knot-.462*join;
      roughness=.49-.131*rings+.085*split+.078*mist+.21*knot+.43*join;
    } else if (kind==="roof") {
      const row=Math.floor(v*6), a=frac(u*6+.5*(row%2)), e=frac(v*6);
      height=.89*Math.sin(a*Math.PI)+.34*e+.041*grit-.44*(1-smooth(e/.09));
      roughness=.48+.16*Math.cos(a*tau)+.12*medium+.14*mist;
    } else if (kind==="cloth") {
      const a=Math.sin(u*tau*111), c=Math.sin(v*tau*111);
      height=.064*(a*a+c*c)+.072*a*c+.028*grit;
      roughness=.51+.155*a*c+.11*grain+.032*grit;
    } else if (kind==="steel") {
      const brush=noise(u,v,8,358);
      const score=smooth((brush-.366)*13);
      height=.023*grit+.11*brush-.1*score;
      roughness=.49+.25*mist+.39*brush+.34*score;
    } else {
      const pore=smooth((grit-.36)*7);
      height+=.16*pore+.019*noise(u,v,704);
      roughness+=.11*pore+.13*grit;
    }
    h[j*width+i]=height;
    pixels[((y+j+gutter)*size+x+i+gutter)*3+1]=Math.round(255*clamp(roughness));
  }
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const u=(i-gutter+width)%width, v=(j-gutter+width)%width;
    const dx=h[v*width+(u+width-1)%width]-h[v*width+(u+1)%width];
    const dy=h[((v+1)%width)*width+u]-h[((v+width-1)%width)*width+u];
    const k=((y+j)*size+x+i)*3;
    pixels[k]=Math.round(255*clamp(.5+dx*1.18));
    pixels[k+1]=pixels[((y+v+gutter)*size+x+u+gutter)*3+1];
    pixels[k+2]=Math.round(255*clamp(.5+dy*1.18));
  }
}

panel(0,0,2048,"paving");
panel(2048,0,2048,"timber");
panel(0,2048,2048,"plaster");
panel(2048,2048,1024,"roof");
panel(3072,2048,1024,"cloth");
panel(2048,3072,1024,"steel");
panel(3072,3072,1024,"oak");

for (const width of [1024,2048,4096]) {
  const file=new URL("relief-v1-"+width+".webp",folder);
  const {size:bytes}=await sharp(pixels,{raw:{width:size,height:size,channels:3}})
    .resize(width,width,{kernel:"lanczos3"})
    .webp({quality:width===4096 ? 83 : 88, effort:4, smartSubsample:true})
    .toFile(file.pathname);
  console.log(file.pathname,bytes);
}
