/*!
Required Notice: Copyright 2026 Kacper (KWH), https://tunnel.gamestheory.org/
License: PolyForm Noncommercial 1.0.0, https://github.com/caspar-11-code/wind-tunnel/blob/main/LICENSE
*/
/* How fast can this device compute a 3D tunnel? D3Q19 lattice Boltzmann (BGK) on WebGPU, a sphere in a 2:1:1 tunnel.
   Speed test only: no turbulence model, no drawing. Results so far: docs/analizy/2026-12-30-tunel-3d.md */
"use strict";
const C=[[0,0,0],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,1,0],[-1,-1,0],[1,-1,0],[-1,1,0],[1,0,1],[-1,0,-1],[1,0,-1],[-1,0,1],[0,1,1],[0,-1,-1],[0,1,-1],[0,-1,1]];
const OPP=[0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15,18,17], WT=C.map((c,d)=>d===0?1/3:d<7?1/18:1/36);
function wgsl(nx,ny,nz,u0,om){
  const N=nx*ny*nz, off=c=>c[0]+c[1]*nx+c[2]*nx*ny;
  const eq=(d,r,x,y,z,q)=>{const c=C[d],cu=[["x",x],["y",y],["z",z]].map(([k,v],a)=>c[a]?`${c[a]>0?"+":"-"}${v}`:"").join("").replace(/^\+/,"")||"0.0";return `${WT[d].toFixed(9)}*${r}*(1.0+3.0*(${cu})+4.5*(${cu})*(${cu})-1.5*${q})`;};
  return `@group(0)@binding(0) var<storage,read> a:array<f32>;@group(0)@binding(1) var<storage,read_write> b:array<f32>;@group(0)@binding(2) var<storage,read> s:array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g:vec3u){
 let X=g.x;let Y=g.y;let Z=g.z; if(X>=${nx}u){return;}
 let i=i32(X+Y*${nx}u+Z*${nx*ny}u);
 if(X==0u||Y==0u||Z==0u||Y==${ny-1}u||Z==${nz-1}u){ ${C.map((_,d)=>`b[${d*N}+i]=${eq(d,"1.0",u0.toFixed(6),"0.0","0.0",(u0*u0).toFixed(8))};`).join("")} return;}
 if(X==${nx-1}u){ ${C.map((_,d)=>`b[${d*N}+i]=a[${d*N}+i-1];`).join("")} return;}
 if(s[i]!=0u){return;}
 ${C.map((c,d)=>d?`let f${d}=select(a[${d*N}+i-(${off(c)})],a[${OPP[d]*N}+i],s[i-(${off(c)})]!=0u);`:`let f0=a[i];`).join("\n ")}
 let r=${C.map((_,d)=>"f"+d).join("+")};
 ${["x","y","z"].map((k,ax)=>`let v${k}=(${C.map((c,d)=>c[ax]?(c[ax]>0?"+":"-")+"f"+d:"").join("").replace(/^\+/,"")})/r;`).join("\n ")}
 let q=vx*vx+vy*vy+vz*vz;
 ${C.map((_,d)=>`b[${d*N}+i]=f${d}+${om.toFixed(6)}*(${eq(d,"r","vx","vy","vz","q")}-f${d});`).join("\n ")}
}`;}
async function run(dev,n,secs){
  const nx=2*n,ny=n,nz=n,N=nx*ny*nz,u0=0.06,R=n*0.11,nu=u0*2*R/200,om=1/(3*nu+0.5);
  dev.pushErrorScope("validation");dev.pushErrorScope("out-of-memory");
  const mk=(sz,u)=>dev.createBuffer({size:sz,usage:u}),U=GPUBufferUsage;
  const A=mk(N*76,U.STORAGE|U.COPY_DST|U.COPY_SRC),B=mk(N*76,U.STORAGE|U.COPY_SRC|U.COPY_DST),S=mk(N*4,U.STORAGE|U.COPY_DST);
  const t=new Float32Array(N);
  for(let d=0;d<19;d++){const cu=C[d][0]*u0;t.fill(WT[d]*(1+3*cu+4.5*cu*cu-1.5*u0*u0));dev.queue.writeBuffer(A,d*N*4,t);dev.queue.writeBuffer(B,d*N*4,t);}
  const m=new Uint32Array(N);for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)if((x-nx*.3)**2+(y-ny/2+.3)**2+(z-nz/2)**2<R*R)m[x+y*nx+z*nx*ny]=1;
  dev.queue.writeBuffer(S,0,m);
  const p=await dev.createComputePipelineAsync({layout:"auto",compute:{module:dev.createShaderModule({code:wgsl(nx,ny,nz,u0,om)}),entryPoint:"main"}});
  const bg=[[A,B],[B,A]].map(([a,b])=>dev.createBindGroup({layout:p.getBindGroupLayout(0),entries:[a,b,S].map((buffer,binding)=>({binding,resource:{buffer}}))}));
  const batch=async k=>{const e=dev.createCommandEncoder(),c=e.beginComputePass();c.setPipeline(p);for(let j=0;j<k;j++){c.setBindGroup(0,bg[j&1]);c.dispatchWorkgroups(Math.ceil(nx/64),ny,nz);}c.end();dev.queue.submit([e.finish()]);await dev.queue.onSubmittedWorkDone();};
  await batch(4);let k=4,steps=4;let t0=performance.now();await batch(4);steps+=4;let dt=performance.now()-t0;k=Math.max(2,Math.min(200,2*Math.round(4*60/dt/2)));
  t0=performance.now();let cnt=0;while(performance.now()-t0<secs*1000){await batch(k);cnt+=k;}
  dt=(performance.now()-t0)/1000;steps+=cnt;
  // read the density and the speed along the axis behind the sphere
  const rb=mk(nx*76,U.MAP_READ|U.COPY_DST),e=dev.createCommandEncoder(),row=(ny/2)*nx+(nz/2)*nx*ny;
  for(let d=0;d<19;d++)e.copyBufferToBuffer(A,(d*N+row)*4,rb,d*nx*4,nx*4);dev.queue.submit([e.finish()]);await rb.mapAsync(GPUMapMode.READ);
  const f=new Float32Array(rb.getMappedRange()),at=x=>{let r=0,v=0;for(let d=0;d<19;d++){r+=f[d*nx+x];v+=C[d][0]*f[d*nx+x];}return[+r.toFixed(3),+(v/r/u0).toFixed(3)];};
  const out={grid:[nx,ny,nz].join("x"),Mcells:+(N/1e6).toFixed(2),MB:Math.round(N*156/1e6),MLUPS:Math.round(N*cnt/dt/1e6),stepsPerSec:Math.round(cnt/dt),stepsPerFrame60:+(cnt/dt/60).toFixed(1),steps,front:at(Math.round(nx*.3-R-2)),wake:at(Math.round(nx*.3+R+3)),far:at(nx-6)};
  rb.unmap();[A,B,S,rb].forEach(b=>b.destroy());
  const e1=await dev.popErrorScope(),e2=await dev.popErrorScope();if(e1||e2)out.error=(e1||e2).message.slice(0,200);
  return out;}
const go=async(pref,sizes,secs)=>{
  const ad=await navigator.gpu?.requestAdapter({powerPreference:pref});if(!ad)return{error:"no adapter"};
  const L=ad.limits,dev=await ad.requestDevice({requiredLimits:{maxStorageBufferBindingSize:L.maxStorageBufferBindingSize,maxBufferSize:L.maxBufferSize}});
  let lost=null;dev.lost.then(x=>lost=x.message);
  const r={pref,gpu:[ad.info?.vendor,ad.info?.architecture,ad.info?.description].join(" "),maxBinding_MB:Math.round(L.maxStorageBufferBindingSize/1e6),f16:ad.features.has("shader-f16"),runs:[]};
  for(const n of sizes){try{r.runs.push(await run(dev,n,secs));}catch(x){r.runs.push({n,error:String(x).slice(0,200)});}}
  if(lost)r.lost=lost;dev.destroy();return r;};
const out=document.getElementById("out"),btn=document.getElementById("start");
btn.addEventListener("click",async()=>{
  btn.disabled=true;out.textContent="Measuring, about 20 seconds…";
  try{const r=await go("high-performance",[48,64,96,128],3);out.textContent=JSON.stringify(r,null,1);}
  catch(e){out.textContent="Error: "+e;}
  btn.disabled=false;
});
