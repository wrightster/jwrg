// Flash test. Surfaces in exactly the same place flicker as the camera moves. This renders every room of the running
// tour (`npm run dev`) three times with a slightly different near plane: only fighting surfaces change.
//   PLAYWRIGHT=/path/to/dir/with/playwright-core CHROME=/path/to/chrome node scripts/tours/flash.mjs http://localhost:4321/listings/{slug}/3d
// Aim for no view above 200 pixels.
import { createRequire } from 'node:module';
const { chromium } = createRequire((process.env.PLAYWRIGHT ?? process.cwd()) + '/')('playwright-core');
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 900, height: 640 } });
await p.goto(process.argv[2]);
await p.waitForFunction(() => window.tour, null, { timeout: 60000 });
await p.waitForTimeout(800);
const r=await p.evaluate(()=>{const R=tour.renderer,gl=R.getContext(),W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,out=[];tour.pins.forEach(q=>q.material.visible=false);R.setAnimationLoop(null);
 const grab=n=>{tour.camera.near=n;tour.camera.updateProjectionMatrix();tour.draw();const a=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,a);return a};
 const test=(name)=>{const n=tour.camera.near,A=grab(n),B=grab(n*1.07),C=grab(n*.94);tour.camera.near=n;let c=0,x=0,y=0;for(let i=0;i<A.length;i+=4){const d=Math.max(Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2]),Math.abs(A[i]-C[i])+Math.abs(A[i+1]-C[i+1])+Math.abs(A[i+2]-C[i+2]));if(d>40){c++;x+=(i/4)%W;y+=H-Math.floor(i/4/W)}}out.push([c,name,c?Math.round(x/c/W*900):0,c?Math.round(y/c/H*(640-118)):0])};
 tour.house.levels.forEach((l,li)=>l.rooms.forEach(q=>{if(q.solid||q.void)return;const xs=q.poly.map(v=>v[0]),ys=q.poly.map(v=>v[1]),c=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];for(const [dx,dy,t] of [[1,.6,'E'],[-1,-.6,'W'],[.6,-1,'S'],[-.6,1,'N']]){tour.stand(li,c,[c[0]+dx,c[1]+dy],-.35);test(q.id+' '+t)}}));
 for(const v of ['outside','2','1']){tour.show(v,true);test(v)}for(const [n,a,l] of [['street',[25,-40],[25,20]],['walk',[40,5],[40,30]],['rear',[30,110],[30,60]],['left',[-40,30],[0,30]],['right',[100,40],[60,40]]]){tour.stand(0,a,l,.05);test('out '+n)}
 return [W*H,out.sort((a,b)=>b[0]-a[0])]});
const t=r[1].reduce((a,q)=>a+q[0],0);console.log('views',r[1].length,'flashing pixels total',t,'views over 200px',r[1].filter(q=>q[0]>200).length);console.log(r[1].slice(0,14).map(q=>q.join(' ')).join('\n'));await b.close();process.exit(0)
