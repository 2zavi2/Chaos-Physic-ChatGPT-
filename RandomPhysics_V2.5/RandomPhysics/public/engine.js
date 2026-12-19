'use strict';
// WebGL 1 renderer with instanced meshes, procedural materials, high-resolution curved models,
// directional/specular lighting, radial contact shadows and GPU particle-like effects.
window.PhysicsRenderer=class PhysicsRenderer{
 constructor(canvas){
  this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance',depth:true});const gl=this.gl;if(!gl)throw Error('WebGL wird nicht unterstützt.');
  this.ext=gl.getExtension('ANGLE_instanced_arrays');this.quality=matchMedia('(pointer:coarse)').matches?'auto':'auto';this.resolution=1;this.spectator={yaw:0,zoom:1,panX:0,panZ:0};this.qualityFactor=1;this.lowDetail=false;
  this.vs=`
  attribute vec3 aPos,aNormal;attribute vec3 aCenter,aScale;attribute vec4 aRotMat;attribute vec3 aColor;
  uniform mat4 uVP;varying vec3 vWorld,vNormal,vColor,vLocal;varying float vMat;
  mat3 yaw(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
  mat3 pitch(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
  mat3 roll(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
  void main(){mat3 rot=roll(aRotMat.z)*pitch(aRotMat.y)*yaw(aRotMat.x);vec3 p=rot*(aPos*aScale)+aCenter;
    vWorld=p;vNormal=normalize(rot*(aNormal/max(abs(aScale),vec3(.001))));vColor=aColor;vLocal=aPos;vMat=aRotMat.w;gl_Position=uVP*vec4(p,1.);}
  `;
  this.fs=`
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform vec3 uEye,uFog,uLight;uniform vec2 uFlow;uniform float uTime,uShadowEnabled,uPass,uShadowStep,uAtmos,uDetail;uniform mat4 uLightVP;uniform sampler2D uShadowTex;varying vec3 vWorld,vNormal,vColor,vLocal;varying float vMat;
  float noise(vec2 p){p=mod(p,97.);return fract(sin(dot(p,vec2(12.9898,78.233)))*4375.53);}
  float smoothNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(noise(i),noise(i+vec2(1.,0.)),f.x),mix(noise(i+vec2(0.,1.)),noise(i+vec2(1.,1.)),f.x),f.y);}
  float crack(vec2 p){if(uDetail<.5){float a=abs(sin(p.x*3.1+sin(p.y*2.7)*1.5));float b=abs(sin(p.y*2.8+sin(p.x*1.6)*1.3));return 1.-smoothstep(.025,.12,min(a,b));}vec2 c=floor(p),f=fract(p);float a=9.,b=9.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec2 off=vec2(float(i),float(j));vec2 point=off+vec2(noise(c+off),noise(c+off+vec2(17.,31.)));float d=dot(f-point,f-point);if(d<a){b=a;a=d;}else if(d<b)b=d;}
    return 1.-smoothstep(.012,.065,b-a);
  }
  float shadowAmount(vec3 pos,float diffuse){
   if(uShadowEnabled<.5)return 1.;
   vec4 p=uLightVP*vec4(pos,1.);vec3 q=p.xyz/p.w*.5+.5;
   if(q.x<=.002||q.x>=.998||q.y<=.002||q.y>=.998||q.z<=0.||q.z>=1.)return 1.;
   float bias=.00145+.0017*(1.-diffuse);float lit=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 uv=q.xy+vec2(float(i),float(j))*uShadowStep;vec2 enc=texture2D(uShadowTex,uv).rg;float depth=enc.x+enc.y/255.;lit+=q.z-bias<=depth?1.:0.;
   }return .34+.66*lit/9.;
  }
  void main(){
   if(uPass>.5){float depth=gl_FragCoord.z;vec2 enc=fract(depth*vec2(1.,255.));enc.x-=enc.y/255.;gl_FragColor=vec4(enc,0.,1.);return;}
   float mat=vMat<0.?-vMat-1.:vMat;float opacity=vMat<0.?.12:1.;
   vec3 n=normalize(vNormal),viewDir=normalize(uEye-vWorld),lightDir=normalize(vec3(-.48,.78,.42));
   float diffuse=max(dot(n,lightDir),0.);float hemi=.22+.24*(n.y*.5+.5);
   vec3 base=vColor;float emissive=0.;float metallic=.15;
   if(mat>.5&&mat<1.5){
     vec2 q=abs(fract(vWorld.xz*.5+.5)-.5);float seam=1.-smoothstep(.006,.022,min(q.x,q.y));float grain=noise(floor(vWorld.xz*28.))*.045;float bolts=1.-smoothstep(.028,.052,length(abs(fract(vWorld.xz*.5)-.5)-vec2(.07)));
     float panel=mod(floor(vWorld.x*.5)+floor(vWorld.z*.5),2.);base*=.88+grain+panel*.035; base=mix(base,base*.50,seam*max(0.,n.y));base=mix(base,base*.54+vec3(.11),bolts*.63*max(0.,n.y));metallic=.42;
   } else if(mat>1.5&&mat<2.5){emissive=.22;metallic=.2;}
   else if(mat>2.5&&mat<3.5){metallic=1.;base*=.93+noise(floor(vWorld.xz*35.))*.035;}
   else if(mat>3.5&&mat<4.5){
     vec2 p=vWorld.xz*.24;float a=sin(p.x+uTime*.6+sin(p.y*1.6))+cos(p.y*1.1-uTime*.35+sin(p.x));
     float b=sin(p.x*3.+p.y*2.+uTime*.45);float hot=smoothstep(.35,.8,abs(a*.46+b*.22));base=mix(vec3(.21,.045,.025),vec3(1.,.34,.045),hot);emissive=.40;
   }else if(mat>4.5&&mat<5.5){
     float f=length(vLocal.xz)*2.;float a=(1.-smoothstep(.04,1.,f))*.34;gl_FragColor=vec4(.02,.035,.065,a);return;
   }else if(mat>5.5&&mat<6.5){
     float f=sin(vLocal.x*24.+sin(vLocal.y*15.))+cos(vLocal.z*26.+sin(vLocal.x*13.));base=mix(base,vec3(.18,.55,.37),smoothstep(.28,.65,f*.5));base=mix(base,vec3(.9,.95,1.),smoothstep(.82,.99,abs(vLocal.y)*2.)*.8);metallic=.22;
   }else if(mat>6.5&&mat<7.5){
     vec2 p=vWorld.xz;float vein=sin(p.x*.62+sin(p.y*.77)*2.5)*.5+.5;
     float fissure=crack(p*.46);float frost=smoothNoise(p*2.7);base=mix(base,vec3(.85,.96,1.),vein*.14+frost*.13+fissure*.39);base*=.95+.025*sin(p.y*8.+p.x*5.);metallic=.94;
   }else if(mat>7.5&&mat<8.5){
     float line=step(.49,fract((vLocal.x+vLocal.z)*6.));base=mix(base,vec3(.08,.11,.14),line*.78);
   }else if(mat>8.5&&mat<9.5){emissive=.55;}
   else if(mat>9.5&&mat<10.5){
     vec2 p=vWorld.xz*.78;float a=sin(p.x*2.3+sin(p.y*1.8+uTime*.63)*2.+uTime*.9),b=cos(p.y*2.7+sin(p.x*1.6-uTime*.7)*1.8-uTime*.55);
     float caustic=pow(1.-abs(a+b)*.5,8.);base=mix(base*.78,vec3(.55,1.,.94),caustic*.43);metallic=.8;emissive=caustic*.07;
   }else if(mat>10.5&&mat<11.5){
     vec2 p=vWorld.xz;float dune=sin(p.x*.68+p.y*.46+sin(p.y*.31)*1.7);float grain=smoothNoise(p*5.);base*=.85+dune*.10+grain*.16;metallic=.05;
   }else if(mat>11.5&&mat<12.5){
     vec2 p=abs(fract(vWorld.xz*.42)-.5);float seams=1.-smoothstep(.012,.035,min(p.x,p.y));float scan=.5+.5*sin(uTime*2.-vWorld.x*.56-vWorld.z*.64);base*=.85; base=mix(base,base*.67+vec3(.25,.36,.48),seams*(.35+scan*.45));emissive=seams*scan*.16;metallic=.68;
   }else if(mat>12.5&&mat<13.5){
     vec2 p=vWorld.xz;float patch=smoothNoise(p*.63);float ripple=sin(p.x*2.+sin(p.y*1.2)+uTime*.38)*.5+.5;base*=.71+.30*patch;base=mix(base,base*.6+vec3(.09,.08,.05),ripple*.19);metallic=.40;
   }else if(mat>13.5&&mat<14.5){
     vec2 p=vWorld.xz;float cr=crack(p*.38);float grain=smoothNoise(p*4.);base*=.81+grain*.24; base=mix(base,base*.38,cr*.62);metallic=.27;
   }else if(mat>14.5&&mat<15.5){
     vec2 p=fract(vWorld.xz*.68)-.5;float ring=1.-smoothstep(.055,.105,abs(length(p)-.29));float wave=.5+.5*sin(uTime*2.4+floor(vWorld.x*.68)*.7+floor(vWorld.z*.68)*.8);base=mix(base*.84,base*.8+vec3(.2,.3,.2),ring*(.45+wave*.3));metallic=.44;
   }else if(mat>15.5&&mat<16.5){
     float grain=smoothNoise(vWorld.xz*1.8);float small=smoothNoise(vWorld.xz*5.4);base*=.77+grain*.18+small*.12;metallic=.32;
   }else if(mat>16.5){
     vec2 direction=uFlow; if(length(direction)<.1)direction=vec2(0.,1.);
     vec2 p=vec2(dot(vWorld.xz,vec2(direction.y,-direction.x)),dot(vWorld.xz,direction));float stripe=1.-smoothstep(.03,.065,abs(fract(p.y*.70-uTime*.65)-.50));
     float chevron=1.-smoothstep(.04,.085,abs(fract(p.y*.42-uTime*.36-abs(fract(p.x*.42)-.5)*.85)-.5));base=mix(base*.69,base*.85+vec3(.25,.28,.2),stripe*.2+chevron*.50);metallic=.5;
   }
   float spec=pow(max(dot(n,normalize(lightDir+viewDir)),0.),mix(14.,90.,metallic))*(.12+metallic*.58);
   float rim=pow(1.-max(dot(n,viewDir),0.),3.)*.18;
   float shadow=shadowAmount(vWorld,diffuse);vec3 reflection=reflect(-viewDir,n);float reflectedSky=smoothstep(-.4,.85,reflection.y);float lightStrip=pow(max(0.,1.-abs(reflection.x+.18)),24.)*smoothstep(.15,.80,reflection.y);
   vec3 env=mix(base*.18,vec3(.31,.43,.58),reflectedSky)*metallic*.20+vec3(.8,.92,1.)*metallic*lightStrip*.115;
   vec3 lighting=base*(hemi+.67*diffuse*shadow)*uLight+spec*shadow*vec3(.91,.97,1.)+rim*vec3(.35,.64,.85)+base*emissive+env;
   float fog=smoothstep(35.-uAtmos*16.,132.-uAtmos*54.,distance(uEye,vWorld));vec3 col=mix(lighting,uFog,fog*.92);col=col*(1.0+.12*(1.-col));gl_FragColor=vec4(clamp(col,0.,1.),opacity);
  }`;
  this.program=this.createProgram(this.vs,this.fs);
  this.attrs={};for(const k of ['Pos','Normal','Center','Scale','RotMat','Color'])this.attrs[k]=gl.getAttribLocation(this.program,'a'+k);
  this.u={};for(const key of ['VP','Eye','Fog','Light','Time','ShadowEnabled','LightVP','ShadowTex','ShadowStep','Pass','Flow','Atmos','Detail'])this.u[key]=gl.getUniformLocation(this.program,'u'+key);
  this.skyProgram=this.createProgram('attribute vec2 aPos;varying vec2 vUV;void main(){vUV=aPos*.5+.5;gl_Position=vec4(aPos,0.,1.);}',`
   precision mediump float;varying vec2 vUV;uniform vec3 uSky,uFog;uniform float uMap,uTime,uAspect;
   float hash(vec2 p){return fract(sin(dot(mod(p,49.),vec2(127.1,311.7)))*4375.53);}
   void main(){vec3 col=mix(uFog,uSky,smoothstep(.0,.85,vUV.y));vec2 uv=vUV;uv.x*=uAspect;float sun=exp(-length((vUV-vec2(.73,.68))*vec2(1.0,.8))*7.);col+=sun*vec3(.12,.085,.045);
   if(uMap<.5){vec2 p=uv*150.;float r=hash(floor(p));float star=step(.989,r)*(1.-smoothstep(.02,.14,length(fract(p)-.5)));col+=star*.78;}
   float clouds=sin(uv.x*9.+vUV.y*5.)*sin(vUV.y*18.-uv.x*6.)*.5+.5;col=mix(col,uFog,clouds*.095);gl_FragColor=vec4(col,1.);}
  `);
  this.skyBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  this.meshes={box:this.roundBox(.035,4),round:this.roundBox(.18,8),sphere:this.sphere(28,18),sphereLow:this.sphere(16,12),cylinder:this.cylinder(32,1,1),cone:this.cylinder(28,1,0),torus:this.torus(48,12),ring:this.ring(64),crystal:this.cylinder(8,1,0),mountain:this.mountain(false),snowcap:this.mountain(true),rock:this.rock(),disk:this.cylinder(32,1,1),plane:this.plane()};
  this.instanceBuffer=gl.createBuffer();this.batches=new Map();this.shadows=new Map();this.visualBatches=new Map();this.ghostBatches=new Map();this.occlusionMode=false;this.sight=null;this.occludedCount=0;this.visualPalette=null;this.themeMapId='';this.themeSignature='';this.colors=new Map();this.eye=[24,27,34];this.target=[0,0,0];this.cameraReady=false;this.particles=[];this.oldPlayers=new Map();this.oldCoreIds=new Set();this.lastRound=-1;this.prevMap='';this.labels=[];this.drawCalls=0;
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);this.initShadow();
 }

 initShadow(){
  const gl=this.gl;this.shadowSize=1024;this.shadowOK=false;
  try{
   this.shadowTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.shadowTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,this.shadowSize,this.shadowSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   this.shadowFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.shadowTex,0);this.shadowDepth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,this.shadowDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,this.shadowSize,this.shadowSize);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.shadowDepth);this.shadowOK=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;this.whiteTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.whiteTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,0,0,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);
  }catch{this.shadowOK=false;gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 }
 shadowPass(){
  const gl=this.gl,enabled=this.shadowOK&&this.quality!=='low'&&(this.quality==='high'||!matchMedia('(pointer:coarse)').matches)&&this.qualityFactor>.72;
  gl.useProgram(this.program);gl.uniform1f(this.u.ShadowEnabled,enabled?1:0);gl.uniform1f(this.u.Pass,0);
  // Bind a texture even when shadows are disabled; WebGL validates samplers.
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.shadowTex||this.whiteTex);gl.uniform1i(this.u.ShadowTex,0);gl.uniform1f(this.u.ShadowStep,1/this.shadowSize);
  if(!enabled)return;
  const ortho=new Float32Array([1/25,0,0,0,0,1/25,0,0,0,0,-2/120,0,0,0,-1,1]);
  const m=PhysicsRenderer.mul(ortho,PhysicsRenderer.view([-34,55,29],[0,0,0]));this.lightVP=m;gl.uniformMatrix4fv(this.u.LightVP,false,m);
  // Do not sample the active render target during its shadow pass.
  gl.bindTexture(gl.TEXTURE_2D,this.whiteTex);gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFbo);gl.viewport(0,0,this.shadowSize,this.shadowSize);gl.clearColor(1,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform1f(this.u.Pass,1);gl.uniform1f(this.u.ShadowEnabled,0);gl.uniformMatrix4fv(this.u.VP,false,m);
  this.flush(this.batches);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.uniform1f(this.u.Pass,0);gl.uniform1f(this.u.ShadowEnabled,1);gl.bindTexture(gl.TEXTURE_2D,this.shadowTex);gl.clearColor(0,0,0,1);
 }
 createProgram(v,f){const gl=this.gl,compile=(t,src)=>{let s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,v));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 mesh(data){const gl=this.gl,b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return {b,count:data.length/6}}
 roundBox(radius,steps){
  const out=[],axes=[[0,1,2],[1,0,2],[2,0,1]];let inner=.5-radius;
  function vertex(axis,u,v,sign){const p=[0,0,0];p[axis[0]]=sign*.5;p[axis[1]]=u;p[axis[2]]=v;const center=p.map(x=>Math.max(-inner,Math.min(inner,x))),d=p.map((x,i)=>x-center[i]),l=Math.hypot(...d)||1;return [...center.map((x,i)=>x+d[i]/l*radius),...d.map(x=>x/l)]}
  // Concentrate subdivisions near the bevel.
  const grid=[-.5,-.5+radius*.25,-.5+radius*.65,-inner,0,inner,.5-radius*.65,.5-radius*.25,.5];
  const g=steps<6?[-.5,-inner,inner,.5]:grid;
  for(const a of axes)for(const sign of [-1,1])for(let i=0;i<g.length-1;i++)for(let j=0;j<g.length-1;j++){
    const p=[vertex(a,g[i],g[j],sign),vertex(a,g[i+1],g[j],sign),vertex(a,g[i+1],g[j+1],sign),vertex(a,g[i],g[j+1],sign)];for(const k of [0,1,2,0,2,3])out.push(...p[k])}
  return this.mesh(out)
 }
 sphere(steps,rows){const d=[],pt=(a,b)=>[Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a)];for(let j=0;j<rows;j++)for(let i=0;i<steps;i++){let a=i*2*Math.PI/steps,b=(i+1)*2*Math.PI/steps,c=j*Math.PI/rows,e=(j+1)*Math.PI/rows;const p=[pt(a,c),pt(b,c),pt(b,e),pt(a,e)];for(const k of [0,1,2,0,2,3])d.push(...p[k].map(x=>x*.5),...p[k])}return this.mesh(d)}
 cylinder(steps,bottom,top){const d=[],v=(p,n)=>d.push(...p,...n);for(let i=0;i<steps;i++){let a=i*Math.PI*2/steps,b=(i+1)*Math.PI*2/steps,c=Math.cos(a),s=Math.sin(a),C=Math.cos(b),S=Math.sin(b),n=[c,(bottom-top)*.5,s],N=[C,(bottom-top)*.5,S];let p=[c*.5*bottom,-.5,s*.5*bottom],q=[C*.5*bottom,-.5,S*.5*bottom],r=[C*.5*top,.5,S*.5*top],t=[c*.5*top,.5,s*.5*top];for(const [pnt,normal] of [[p,n],[q,N],[r,N],[p,n],[r,N],[t,n]])v(pnt,normal);for(const x of [[0,.5,0],r,t])v(x,[0,1,0]);for(const x of [[0,-.5,0],p,q])v(x,[0,-1,0])}return this.mesh(d)}
 torus(steps,rows){const d=[],pt=(a,b)=>{const r=.37+.13*Math.cos(b);return [r*Math.cos(a),.13*Math.sin(b),r*Math.sin(a),Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)]};for(let i=0;i<steps;i++)for(let j=0;j<rows;j++){const a=i*2*Math.PI/steps,b=(i+1)*2*Math.PI/steps,c=j*2*Math.PI/rows,e=(j+1)*2*Math.PI/rows,p=[pt(a,c),pt(b,c),pt(b,e),pt(a,e)];for(const k of [0,1,2,0,2,3])d.push(...p[k])}return this.mesh(d)}

 ring(steps){
  const out=[],pt=(i,r)=>[Math.cos(i*Math.PI*2/steps)*r,0,Math.sin(i*Math.PI*2/steps)*r];
  for(let i=0;i<steps;i++){const a=pt(i,.5),b=pt(i+1,.5),c=pt(i+1,.48),d=pt(i,.48);for(const q of [a,b,c,a,c,d])out.push(...q,0,1,0)}
  return this.mesh(out)
 }
 mountain(cap){
  const n=28,levels=9,out=[];const st=cap?.60:0,ed=1,pt=(a,h)=>{
   const theta=a*2*Math.PI/n;
   const ridge=1+.13*Math.cos(theta*5+.6)+.07*Math.sin(theta*9+1.4);
   const radius=.5*Math.pow(Math.max(.004,1-h),.88)*ridge*(1+.055*Math.sin(h*21+theta*3));
   return [Math.cos(theta)*radius+(h*h)*.065,(h-st)/(ed-st)-.5,Math.sin(theta)*radius+(h*h)*.035];
  };
  const emit=(a,b,c)=>{const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),nn=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];let l=Math.hypot(...nn)||1;let normal=nn.map(x=>x/l);if(normal[0]*(a[0]+b[0]+c[0])+normal[2]*(a[2]+b[2]+c[2])<0)normal=normal.map(x=>-x);out.push(...a,...normal,...b,...normal,...c,...normal)};
  for(let i=0;i<n;i++)for(let j=0;j<levels;j++){const h=st+(ed-st)*j/levels,H=st+(ed-st)*(j+1)/levels,a=pt(i,h),b=pt(i+1,h),c=pt(i+1,H),d=pt(i,H);emit(a,b,c);emit(a,c,d)}
  return this.mesh(out)
 }
 rock(){
  const out=[],n=18,m=12,pt=(i,j)=>{let a=i*6.2831853/n,b=j*Math.PI/m,r=.5*(1+.10*Math.sin(a*5+b*4)+.07*Math.cos(a*3-b*8));return [r*Math.cos(a)*Math.sin(b),r*Math.cos(b),r*Math.sin(a)*Math.sin(b)]};
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){const q=[pt(i,j),pt(i+1,j),pt(i+1,j+1),pt(i,j+1)];for(const k of [0,1,2,0,2,3]){const p=q[k],len=Math.hypot(...p)||1;out.push(...p,...p.map(x=>x/len))}}return this.mesh(out)
 }
 plane(){return this.mesh([-.5,0,-.5,0,1,0,.5,0,-.5,0,1,0,.5,0,.5,0,1,0,-.5,0,-.5,0,1,0,.5,0,.5,0,1,0,-.5,0,.5,0,1,0])}
 color(hex){if(Array.isArray(hex))return hex;if(this.colors.has(hex))return this.colors.get(hex);const s=String(hex).replace('#','');const c=[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255);this.colors.set(hex,c);return c}
 // Test the camera-to-player segment against an oriented mesh box. Transform the ray into local axes.
 static sightHit(eye,point,center,scale,yaw=0,pitch=0,roll=0,pad=.22){
  const inv=p=>{let [x,y,z]=p.map((v,i)=>v-center[i]);let c=Math.cos(roll),s=Math.sin(roll);[x,y]=[x*c+y*s,-x*s+y*c];c=Math.cos(pitch);s=Math.sin(pitch);[y,z]=[y*c+z*s,-y*s+z*c];c=Math.cos(yaw);s=Math.sin(yaw);[x,z]=[x*c-z*s,x*s+z*c];return [x,y,z]};
  const a=inv(eye),b=inv(point);let lo=0,hi=.995;
  for(let i=0;i<3;i++){const half=scale[i]*.5+pad,delta=b[i]-a[i];if(Math.abs(delta)<1e-8){if(Math.abs(a[i])>half)return false;continue}let l=(-half-a[i])/delta,h=(half-a[i])/delta;if(l>h)[l,h]=[h,l];lo=Math.max(lo,l);hi=Math.min(hi,h);if(lo>hi)return false}
  return hi>=0&&lo<.995
 }
 obj(mesh,x,y,z,sx,sy,sz,color,yaw=0,mode=0,pitch=0,roll=0){
  if(!this.meshes[mesh]||![x,y,z,sx,sy,sz].every(Number.isFinite)||sx<=0||sy<=0||sz<=0)return;
  // Only decorative scenery and actual obstacle models can fade. Floors, local player, items and effects stay solid.
  const ghost=mode!==5&&this.occlusionMode&&this.sight&&this.sight.some(point=>PhysicsRenderer.sightHit(this.eye,point,[x,y,z],[sx,sy,sz],yaw,pitch,roll));
  if(ghost)this.occludedCount++;
  const batch=mode===5?this.shadows:ghost?this.ghostBatches:this.isFX?this.visualBatches:this.batches;let arr=batch.get(mesh);if(!arr){arr=[];batch.set(mesh,arr)}arr.push(x,y,z,sx,sy,sz,yaw,pitch,roll,ghost?-mode-1:mode,...this.color(color))
 }
 shadow(x,y,z,w,d=w,tx=0,tz=0){this.obj('plane',x,y+.018,z,w,1,d,'#000000',0,5,-tz,tx)}
 resize(){
  const c=this.canvas,mobile=matchMedia('(pointer:coarse)').matches;let ratio=this.quality==='high'?Math.min(devicePixelRatio||1,2):this.quality==='low'?1:Math.min(devicePixelRatio||1,mobile?1.35:1.75);
  let dpr=ratio*this.resolution*this.qualityFactor,w=Math.max(1,Math.floor(c.clientWidth*dpr)),h=Math.max(1,Math.floor(c.clientHeight*dpr));if(c.width!==w||c.height!==h){c.width=w;c.height=h}this.gl.viewport(0,0,w,h)
 }
 static mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o}
 static perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0])}
 static view(eye,target){const norm=v=>{let l=Math.hypot(...v)||1;return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),z=norm(eye.map((x,i)=>x-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
 project(x,y,z){const m=this.vp,w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w<=.1)return null;const nx=(m[0]*x+m[4]*y+m[8]*z+m[12])/w,ny=(m[1]*x+m[5]*y+m[9]*z+m[13])/w;if(Math.abs(nx)>1.05||Math.abs(ny)>1.05)return null;return {x:(nx*.5+.5)*this.canvas.clientWidth,y:(.5-ny*.5)*this.canvas.clientHeight}}
 sky(map,t){
  const gl=this.gl,p=this.skyProgram;gl.disable(gl.DEPTH_TEST);gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuffer);const a=gl.getAttribLocation(p,'aPos');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  gl.uniform3fv(gl.getUniformLocation(p,'uSky'),this.color(map.palette.sky));gl.uniform3fv(gl.getUniformLocation(p,'uFog'),this.color(map.palette.fog));gl.uniform1f(gl.getUniformLocation(p,'uMap'),RP.MAPS.findIndex(m=>m.id===map.id));gl.uniform1f(gl.getUniformLocation(p,'uTime'),t);gl.uniform1f(gl.getUniformLocation(p,'uAspect'),this.canvas.width/this.canvas.height);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(a);gl.enable(gl.DEPTH_TEST);
 }
 flush(batch,shadow=false){
  const gl=this.gl;if(shadow){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)}
  for(const [key,arr] of batch){if(!arr.length)continue;const m=this.meshes[key],a=this.attrs;gl.bindBuffer(gl.ARRAY_BUFFER,m.b);gl.enableVertexAttribArray(a.Pos);gl.enableVertexAttribArray(a.Normal);gl.vertexAttribPointer(a.Pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(a.Normal,3,gl.FLOAT,false,24,12);
   if(this.ext){
    gl.bindBuffer(gl.ARRAY_BUFFER,this.instanceBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.DYNAMIC_DRAW);
    for(const [loc,size,off] of [[a.Center,3,0],[a.Scale,3,12],[a.RotMat,4,24],[a.Color,3,40]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,52,off);this.ext.vertexAttribDivisorANGLE(loc,1)}
    this.ext.drawArraysInstancedANGLE(gl.TRIANGLES,0,m.count,arr.length/13);this.drawCalls++;
    for(const loc of [a.Center,a.Scale,a.RotMat,a.Color]){this.ext.vertexAttribDivisorANGLE(loc,0);gl.disableVertexAttribArray(loc)}
   }else{
    for(const loc of [a.Center,a.Scale,a.RotMat,a.Color])gl.disableVertexAttribArray(loc);
    for(let i=0;i<arr.length;i+=13){gl.vertexAttrib3f(a.Center,...arr.slice(i,i+3));gl.vertexAttrib3f(a.Scale,...arr.slice(i+3,i+6));gl.vertexAttrib4f(a.RotMat,...arr.slice(i+6,i+10));gl.vertexAttrib3f(a.Color,...arr.slice(i+10,i+13));gl.drawArrays(gl.TRIANGLES,0,m.count);this.drawCalls++}
   }
   gl.disableVertexAttribArray(a.Pos);gl.disableVertexAttribArray(a.Normal);
  }
  if(shadow){gl.depthMask(true);gl.disable(gl.BLEND)}
 }
 camera(state,me,time,dt,menu,spectator){
  const narrow=this.canvas.width/this.canvas.height<.8,follow=!!me&&!spectator&&(me.active||me.lives>0),flip=state.rule?.flip;
  const localY=me?RP.clamp(me.y,-1,13.5):0,bodyY=localY+(flip?-.75:.85)*(me?.scale||1);
  const focus=menu?[0,0,0]:follow?[RP.clamp(me.x,-22,22),bodyY*.86,RP.clamp(me.z,-22,22)-.85]:[this.spectator.panX,1,this.spectator.panZ];
  const yaw=menu?Math.sin(time*.12)*.55:spectator?this.spectator.yaw:0,zoom=spectator?this.spectator.zoom:1,d=menu?31:spectator?(narrow?27:25):(narrow?14.7:12.3);
  const dest=[focus[0]+Math.sin(yaw)*d*zoom,focus[1]+(menu?25:spectator?26:narrow?21:17.8)*zoom,focus[2]+Math.cos(yaw)*d*zoom];
  if(state.rule?.quake&&!menu){dest[0]+=Math.sin(time*29)*.07;dest[1]+=Math.cos(time*26)*.065}
  if(!this.cameraReady||this.cameraMap!==state.map||this.cameraRound!==state.round||follow&&Math.hypot(focus[0]-this.target[0],focus[2]-this.target[2])>9){this.eye=dest;this.target=focus;this.cameraReady=true}
  else {const a=1-Math.exp(-dt*9);for(let i=0;i<3;i++){this.eye[i]+=(dest[i]-this.eye[i])*a;this.target[i]+=(focus[i]-this.target[i])*a}}
  this.cameraMap=state.map;this.cameraRound=state.round;
  this.sight=follow&&me.active?[[me.x,bodyY,me.z],[me.x,localY+(flip?-1.35:1.35)*(me.scale||1),me.z],[me.x,localY+(flip?-.24:.24)*(me.scale||1),me.z]]:null;
  this.vp=PhysicsRenderer.mul(PhysicsRenderer.perspective(Math.PI/3.15,this.canvas.width/this.canvas.height,.10,190),PhysicsRenderer.view(this.eye,this.target));
 }
 themedMap(base,rule,dt){
  const primary=RP.dominantTheme(rule),parts=RP.themeParts(rule),theme=RP.THEMES[primary]||RP.THEMES.normal;
  const target={},lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  for(const key of Object.keys(base.palette)){let normal=this.color(base.palette[key]),desired=theme[key]?this.color(theme[key]):normal;
    if(parts.length>1&&['edge','accent','fog'].includes(key)){const secondary=parts.find(id=>id!==primary);if(secondary&&RP.THEMES[secondary]?.[key])desired=lerp(desired,this.color(RP.THEMES[secondary][key]),.23)}
    target[key]=primary==='normal'?normal:lerp(normal,desired,key==='top'?.94:.87)
  }
  if(!this.visualPalette||this.themeMapId!==base.id){this.visualPalette=Object.fromEntries(Object.entries(target).map(([k,v])=>[k,v.slice()]));this.themeMapId=base.id}
  const blend=1-Math.exp(-dt*5.2);
  for(const key of Object.keys(target))this.visualPalette[key]=lerp(this.visualPalette[key],target[key],blend);
  return {...base,palette:this.visualPalette,themeId:primary,themeDetails:parts.map(id=>RP.THEMES[id]?.detail).filter(Boolean),themeMat:theme.material,atmos:primary==='sandstorm'?.9:primary==='water'?.72:primary==='ice'?.25:0}
 }
 fx(...args){this.isFX=true;this.obj(...args);this.isFX=false}
 scenery(map,t){
  const d=this.obj.bind(this),p=map.palette,detail=!this.lowDetail;
  if(map.id==='space'){
    // A distant planet, orbital rings and a communications array.
    d('sphere',-48,-12,-64,44,44,44,'#4c91ba',.16,6);d('torus',-48,-12,-64,66,2,66,'#739caf',.45,3,.32,.5);
    for(const sign of [-1,1]){d('box',sign*27,-3,-5,15,1,3,p.dark);for(let j=0;j<5;j++)for(const z of [-3,3]){d('box',sign*(22+j*2.7),-2,z-5,2.4,.15,4.7,'#405f99',0,1);d('box',sign*(22+j*2.7),-1.9,z-5,2.42,.07,.07,'#7db3dc',0,2)}d('cylinder',sign*28,-1,8,2,5,2,'#acbbc9',0,3);d('sphere',sign*28,1.7,8,2.5,1.2,2.5,'#dbe7f0',0,3)}
    for(const sign of [-1,1]){
     d('round',sign*23,-1,-15,6,5,8,'#8da0b4',0,3);d('round',sign*23,1.8,-15,5.8,.7,7.8,'#465f7d',0,3);
     for(let i=0;i<4;i++){d('round',sign*23-1.85+i*1.22,.5,-10.97,.91,1.14,.11,'#1d334f',0,3);d('round',sign*23-1.85+i*1.22,.57,-10.89,.71,.76,.06,'#91d5f4',0,2)}
     for(const z of [-18,-12]){d('cylinder',sign*23,-3.9,z,1.4,1.5,1.4,'#627e92',0,3);d('torus',sign*23,-4.55,z,1.6,.25,1.6,p.edge,0,2)}
    }
    for(const sign of [-1,1]){d('round',sign*24,-4,12,5,3,7,'#40556e',0,3);for(let j=0;j<4;j++){d('box',sign*24-1.6+j*1.07,-2.46,12,.53,.06,5.2,p.edge,0,2);d('cylinder',sign*24-1.5+j, -3.4,15.55,.50,.30,.50,'#ccd5df',0,3,Math.PI/2)}}
    d('cylinder',-22,2,-14,1.2,8,1.2,p.dark,0,3);d('torus',-22,6,-14,4,1.2,4,p.edge,0,2);d('sphere',-22,7,-14,3,1.5,3,'#bfc9dc',0,3)
  }else if(map.id==='volcano'){
    d('box',0,-5,0,110,.4,110,map.themeId==='ice'?p.top:map.themeId==='water'?p.top:map.themeId==='mud'?p.base:'#ff522d',0,['ice','water','mud','sandstorm'].includes(map.themeId)?map.themeMat:4);
    for(let i=0;i<10;i++){let a=i*2.39,x=Math.cos(a)*(30+i%3*9),z=Math.sin(a)*(30+i%3*9),h=10+(i*7%14);d('mountain',x,-3+h/2,z,18+(i%3)*6,h,20,map.themeId!=='normal'?p.base:'#69505a',a,0);d('snowcap',x,-3+h*.80+.026,z,18+(i%3)*6,h*.40,20,map.themeId==='ice'?'#d9faff':map.themeId!=='normal'?p.accent:'#a75e49',a,0);for(let j=0;j<3;j++)d('rock',x+Math.cos(j*2.1)*7,-2.5,z+Math.sin(j*2.1)*7,5+j,3+j*.5,4,'#563e49',a+j)}
    if(detail&&map.themeId!=='ice'&&map.themeId!=='water')for(let i=0;i<20;i++){let a=i*2.4,r=22+(i%4)*4;d('sphereLow',Math.cos(a)*r,-3+Math.sin(t+i)*.15,Math.sin(a)*r,1.2+(i%3)*.4,1.2,1.2,'#ff8b38',0,2)}
  }else if(map.id==='ice'){
    d('box',0,-8,0,115,1,115,map.themeId==='normal'?'#96bbd5':p.base,0,map.themeMat??7);for(let i=0;i<16;i++){let a=i*2.39,x=Math.cos(a)*25,z=Math.sin(a)*25;d('rock',x,-5,z,4+(i%3),2.5,3.5,'#c9e8f4',a,7);d('crystal',x,-3.5,z,.9,2+(i%4)*.5,.9,'#94d4e5',a,7)}
    for(let i=0;i<15;i++){let a=i*2.399,x=Math.cos(a)*(35+i%3*8),z=Math.sin(a)*(35+i%3*8),h=13+i%5*5;d('mountain',x,-7+h/2,z,24,h,27,map.themeId==='normal'?'#729bb8':p.base,a);d('snowcap',x,-7+h*.80+.07,z,24.2,h*.402,27.2,'#e1f3fc',a,7);if(i%3===0)d('mountain',x+5,-1,z-5,12,12,12,'#a2cada',a)}
  }else{
    d('box',0,-6,0,105,1,105,map.themeId==='normal'?'#4b5963':p.dark,0,map.themeMat??1);
    for(const x of [-24,24])for(const z of [-24,0,24]){d('box',x,3,z,3,18,3,'#48566a',0,3);d('box',x,10,z,4.8,1,4.8,'#c38d51',0,8);d('box',x,2,z,4,.2,4,p.edge,0,2)}
    for(const z of [-24,24]){d('box',0,11.8,z,51,2,2,'#46596a',0,3);d('box',0,12.9,z,51,.18,.18,p.edge,0,2);for(let x=-20;x<=20;x+=8)d('box',x,9.8,z,4,.35,1,'#d4f5ff',0,2)}
    for(let i=0;i<4;i++){const x=-18+i*12;d('cylinder',x,0,-29,7,12,7,'#75818c',0,3);for(let j=0;j<3;j++)d('torus',x,-3+j*4,-29,7.3,1.3,7.3,'#adb5b4',0,3);d('cylinder',x,6.2,-29,6,.45,6,'#a1aeb7',0,3)}
    // Factory wall panels, lit clerestory windows and pipework beyond the playable area.
    d('box',0,3,-33,55,18,2,'#3d4c5a',0,3);for(let i=-5;i<=5;i++){let x=i*4.8;d('box',x,7.2,-31.85,4.2,3.3,.16,'#263b4a',0,3);d('box',x,7.2,-31.72,3.7,2.7,.1,'#93b7c8',0,2);d('box',x,7.2,-31.61,.14,3,.12,'#445764');d('box',x,7.2,-31.61,3.8,.13,.12,'#445764')}
    for(const z of [-24,24]){d('cylinder',0,9.8,z,.67,45,.67,'#b77746',0,3,0,Math.PI/2);for(let i=-4;i<=4;i++)d('torus',i*5,9.8,z,1.05,.48,1.05,'#c7a57f',0,3,0,Math.PI/2)}
    for(let i=-5;i<=5;i++){const x=i*4.4;d('box',x,-.55,-31.74,2.1,2.9,.12,'#273b48',0,3);d('box',x,1.04,-31.58,2.1,.085,.12,p.edge,0,2);d('box',x-1.6,2.8,-31.45,.14,4.2,.15,'#657585',0,3)}
    d('box',0,8,-25,33,.8,1.2,'#cf9858',0,8);const x=Math.sin(t*.3)*10;d('round',x,7.4,-25,2,1.2,1.7,'#efb35f',0,3);d('cylinder',x,5,-25,.16,4,.16,'#3b4658');d('torus',x,2.8,-25,1.1,1,1.1,'#d6b05d',0,3,Math.PI/2)
  }
 }
 arena(s,map,t){
  const d=this.obj.bind(this),p=map.palette,tx=s.tiltX||0,tz=s.tiltZ||0,g=(x,z)=>x*tx+z*tz,tiles=RP.surfaceTiles(map,s.size,s.broken||[]),detail=!this.lowDetail;
  for(const a of tiles){if(a.broken)continue;let x=a.x,z=a.z,y=g(x,z),warn=a.id===s.crack,color=warn&&Math.sin(t*15)>0?'#ff7852':a.kind==='bridge'&&map.themeId==='normal'?p.dark:p.top,base=map.id==='ice'&&map.themeId==='normal'?'#6c9eb7':p.base,mat=map.themeMat??(map.id==='ice'?7:1);
    d('box',x,y-.68,z,a.w,1.32,a.d,base,0,3,-tz,tx);d('box',x,y-1.42,z,a.w*.92,.17,a.d*.92,p.dark,0,3,-tz,tx);d('box',x,y-.085,z,a.w,.17,a.d,color,0,mat,-tz,tx);
    if(map.id==='volcano'&&a.kind!=='bridge'){d('round',x,y-1.33,z,a.w*.92,1,a.d*.92,p.dark,0,0,-tz,tx);for(let i=0;i<4;i++){const xx=x+Math.sin(i*2.4)*a.w*.33,zz=z+Math.cos(i*2.4)*a.d*.33;d('cone',xx,g(xx,zz)-2,zz,2,1.6,2,p.dark,i)}}
    for(const sign of [-1,1]){
      d('box',x+sign*(a.w/2-.07),g(x+sign*(a.w/2-.07),z)+.035,z,.13,.06,a.d,p.edge,0,2,-tz,tx);
      d('box',x,g(x,z+sign*(a.d/2-.07))+.035,z+sign*(a.d/2-.07),a.w,.06,.13,p.edge,0,2,-tz,tx);
    }
    if(detail&&a.w>5&&a.d>5){for(const sx of [-1,1])for(const sz of [-1,1]){const xx=x+sx*(a.w/2-.5),zz=z+sz*(a.d/2-.5);d('round',xx,g(xx,zz)+.08,zz,.8,.10,.8,p.accent,.78,8);d('box',xx,g(xx,zz)-.75,zz,1.1,1.1,1.1,p.dark,0,3);d('cylinder',xx,g(xx,zz)+.12,zz,.17,.1,.17,'#bbc7ce',0,3)}}
    if(detail&&a.w>4&&a.d>4){for(const sign of [-1,1]){const xx=x+sign*(a.w/2-.28);d('box',xx,g(xx,z)+.041,z,.055,.025,a.d*.81,p.accent,0,2,-tz,tx);const zz=z+sign*(a.d/2-.28);d('box',x,g(x,zz)+.041,zz,a.w*.81,.025,.055,p.accent,0,2,-tz,tx)}}
    if(map.id==='space'&&a.kind==='wing'){const zz=z+(z?Math.sign(z)*a.d*.30:0),xx=x+(x?Math.sign(x)*a.w*.30:0);d('box',xx,g(xx,zz)-1.4,zz,2.8,.6,2.8,'#526984',0,3);d('cylinder',xx,g(xx,zz)-1.95,zz,1.5,.7,1.5,p.edge,0,2)}
  }
  this.occlusionMode=true;for(const b of map.blocks){if(!RP.floorAt(map,b.x,b.z,s.size,s.broken||[]))continue;const y=g(b.x,b.z);this.shadow(b.x,y,b.z,b.w*1.5,b.d*1.5,tx,tz);
    if(b.kind==='rock'||b.kind==='ice'){
      d('round',b.x,y+b.h*.49,b.z,b.w,b.h*.98,b.d,map.themeId!=='normal'?p.top:b.kind==='ice'?'#8acfe2':'#67535b',0,map.themeMat??(b.kind==='ice'?7:14));
      d('round',b.x,y+b.h*.18,b.z,b.w*.98,b.h*.32,b.d*.98,p.dark,0,3);
      for(let i=0;i<4;i++){let a=i*1.57;d('crystal',b.x+Math.cos(a)*b.w*.24,y+b.h*.80,b.z+Math.sin(a)*b.d*.24,.48,b.h*.34,.48,b.kind==='ice'?'#d8fbff':'#b77a58',a,b.kind==='ice'?7:0,.14)}
    }else{
      d('round',b.x,y+b.h*.48,b.z,b.w,b.h*.96,b.d,p.dark,0,3);d('round',b.x,y+b.h*.84,b.z,b.w,b.h*.22,b.d,map.themeId==='ice'?p.top:p.base,0,map.themeMat===7?7:3);
      for(const sign of [-1,1]){d('box',b.x,y+b.h*.45,b.z+sign*b.d*.507,b.w*.7,b.h*.23,.06,'#152c41',0,3);d('box',b.x,y+b.h*.45,b.z+sign*b.d*.53,b.w*.46,.10,.07,p.edge,0,2);d('box',b.x+sign*b.w*.51,y+b.h*.48,b.z,.07,.13,b.d*.65,p.accent,0,2)}
      if(b.kind==='reactor'){d('cylinder',b.x,y+b.h-.025,b.z,b.w*.59,.05,b.d*.59,p.edge,0,2);d('cylinder',b.x,y+b.h-.012,b.z,b.w*.39,.024,b.d*.39,p.dark,0,3)}
      if(b.kind==='machine'){d('round',b.x,y+b.h-.04,b.z,b.w*.63,.08,b.d*.67,p.base,0,3);d('ring',b.x,y+b.h-.012,b.z,b.w*.49,.025,b.d*.49,p.accent,0,2);for(let i=-1;i<=1;i++)d('box',b.x+i*.23,y+b.h-.012,b.z+.71,.09,.024,.35,p.dark,0,3);for(const u of [-.6,0,.6])d('box',b.x+u,y+.6,b.z+b.d/2+.065,.1,.5,.08,p.accent,0,8)}
    }
  }
  this.occlusionMode=false;
  if(map.belts)for(const b of map.belts){const x0=Math.max(-s.size,b.x-b.w/2),x1=Math.min(s.size,b.x+b.w/2),z0=Math.max(-s.size,b.z-b.d/2),z1=Math.min(s.size,b.z+b.d/2);if(x1-x0<=0||z1-z0<=0)continue;const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,l=z1-z0;
    d('box',x,g(x,z)+.025,z,w,.05,l,map.themeId==='normal'?'#283746':p.dark,0,map.themeMat??3,-tz,tx);
    for(let j=0;j<l;j+=1.3){let zz=z0+((j+t*b.dz*3)%l+l)%l;d('box',x,g(x,zz)+.058,zz,w*.94,.025,.12,'#71818d',0,3,-tz,tx)}for(const xx of [x0+.08,x1-.08])d('box',xx,g(xx,z)+.063,z,.12,.07,l,'#f1b960',0,8,-tz,tx)}
  if(s.settings?.game==='hill'){d('torus',0,g(0,0)+.07,0,6.5,.13,6.5,'#a8e8ff',0,2);d('cylinder',0,.026,0,5.9,.05,5.9,'#496686',0,1)}
  if(s.settings?.game==='race')for(let i=0;i<RP.RACE.length;i++){const [x,z]=RP.RACE[i],active=s.me?.checkpoint===i;d('torus',x,g(x,z)+.12,z,3.8,.22,3.8,active?'#7bffcf':'#869ed2',0,2);d('torus',x,g(x,z)+1.55,z,3.2,2.7,3.2,active?'#7bffcf':'#667e9e',0,2,Math.PI/2)}
  if(s.rule?.flip){for(const sign of [-1,1]){d('box',sign*(s.size-.15),7,0,.16,.12,s.size*2,'#a2b9ff',0,2);d('box',0,7,sign*(s.size-.15),s.size*2,.12,.16,'#a2b9ff',0,2)}d('torus',0,7,0,4,.15,4,'#a2b9ff',t,2)}
  if(s.rule?.blackhole){d('sphere',0,1.1,0,1.75,1.75,1.75,'#020716',0,0);for(let i=0;i<3;i++)d('torus',0,1.1,0,3+i*.65,.3,3+i*.65,i%2?'#b497fd':'#7051da',t*.8+i,2,.25+i*.28,i*.25)}
  this.occlusionMode=true;for(const b of s.bumps||[]){const y=g(b.x,b.z);if(!RP.floorAt(map,b.x,b.z,s.size,s.broken||[]))continue;this.shadow(b.x,y,b.z,b.r*2.8,b.r*2.8,tx,tz);
    if(b.kind==='snow'||b.kind==='rock'){d('sphere',b.x,y+b.r,b.z,b.r*2,b.r*2,b.r*2,map.themeId==='ice'?'#c5f3ff':b.kind==='snow'?'#e4f6fb':'#705358',t, map.themeId==='ice'||b.kind==='snow'?7:0,t*.7);for(let i=0;i<3;i++)d('sphereLow',b.x+Math.sin(t+i*2.4)*b.r*.60,y+b.r+.1,b.z+Math.cos(t+i*2.4)*b.r*.60,.30,.32,.30,b.kind==='snow'?'#c3e3ed':'#987065',t)}
    else{const r=b.r;d('cylinder',b.x,y+.32,b.z,r*2,.62,r*2,'#4f6173',0,3);d('torus',b.x,y+.55,b.z,r*2,.45,r*2,p.accent,t,2);d('round',b.x,y+.88,b.z,r*1.55,.52,r*1.55,map.themeId==='normal'?'#c0774f':p.accent,t,map.themeMat===7?7:3);d('cylinder',b.x,y+1.17,b.z,r*.82,.1,r*.82,'#d9e7ea',0,3)}
  }
  this.occlusionMode=false;for(const c of s.cores||[]){if(!RP.floorAt(map,c.x,c.z,s.size,s.broken||[]))continue;const y=(s.rule?.flip?6:g(c.x,c.z)+.9)+Math.sin(t*3+c.id)*.13;if(!s.rule?.flip)this.shadow(c.x,g(c.x,c.z),c.z,1.1,1.1,tx,tz);
    d('crystal',c.x,y+.19,c.z,.65,.56,.65,'#ffdc7f',t*1.8+c.id,2);d('crystal',c.x,y-.18,c.z,.65,.56,.65,'#ffb74f',t*1.8+c.id,2,Math.PI);d('torus',c.x,y,c.z,.94,.13,.94,'#dca95e',t,2,.2);
  }
 }
 environmentFX(s,map,t){
  const f=this.fx.bind(this),g=(x,z)=>x*(s.tiltX||0)+z*(s.tiltZ||0),p=map.palette,details=map.themeDetails||[],n=this.lowDetail?14:42,inside=(x,z)=>RP.floorAt(map,x,z,s.size,s.broken||[]);
  // These decorations are flush with the ground or atmospheric, never extra invisible obstacles.
  if(details.includes('snow')){
    for(const a of RP.surfaceTiles(map,s.size,s.broken||[])){if(a.broken)continue;for(let i=0;i<4;i++){const sx=i%2?-1:1,sz=i<2?-1:1,x=a.x+sx*(a.w/2-.23),z=a.z+sz*(a.d/2-.23);f('crystal',x,g(x,z)+.09,z,.20,.20,.22,'#dcfaff',i,7)}}
    for(let i=0;i<n;i++){let x=((i*7.37+t*.38+80)%38)-19,z=((i*11.83+t*.14+80)%38)-19,y=1+(((i*3.71-t*.8)%9+9)%9);f('sphereLow',x,y,z,.075+(i%3)*.035,.10,.08,'#e2fbff',i,2)}
  }
  if(details.includes('sand')||details.includes('wind')){
    for(let i=0;i<n;i++){const x=((i*8.74+t*(details.includes('sand')?6:9)+100)%44)-22,z=((i*11.43+t*1.7+80)%42)-21,y=.25+(i%8)*.48;f('round',x,y,z,details.includes('sand')?.55:1.55,.034,.045,details.includes('sand')?'#f0d39d':'#d5ecff',-.25,2)}
  }
  if(details.includes('water')){
    for(let i=0;i<n;i++){const x=Math.sin(i*2.399+t*.12)*((i%8)+2),z=Math.cos(i*2.4+t*.16)*((i%7)+2),y=.15+((i*.71+t*.95)%6);const r=.10+(i%4)*.03;f('torus',x,y,z,r,.07,r,'#c5ffff',i,2,Math.PI/2)}
  }
  if(details.includes('stars')||details.includes('slow')){for(let i=0;i<n/2;i++){const x=Math.sin(i*2.4+t*.12)*((i%8)+4),z=Math.cos(i*2.4+t*.12)*((i%8)+4);f('crystal',x,.5+Math.sin(t*.8+i)*.3+i%3,z,.075,.16,.075,'#e6e9ff',t+i,2)}}
  if(details.includes('speed')||details.includes('conveyor')||details.includes('arrows')||details.includes('nojump')){
    const flow=s.special?.flow||{x:0,z:details.includes('arrows')?-1:1},angle=Math.atan2(flow.x,flow.z);
    const stride=this.lowDetail?6:4.5;
    for(let x=-13.5;x<=13.5;x+=stride)for(let z=-13.5;z<=13.5;z+=stride){if(!inside(x,z))continue;
      const xx=x+Math.sin(angle)*.18,zz=z+Math.cos(angle)*.18,y=g(xx,zz)+.048;for(const side of [-1,1])f('box',xx+Math.cos(angle)*side*.16,y,zz-Math.sin(angle)*side*.16,.08,.044,.55,p.edge,angle+side*.65,2)
    }
  }
  if(details.includes('heavy')||details.includes('quake')){for(let i=0;i<(this.lowDetail?12:24);i++){const x=Math.sin(i*2.39)*(4+i%10),z=Math.cos(i*2.39)*(4+i%10);if(inside(x,z))f('rock',x,g(x,z)+.015,z,.23,.06,.17,p.base,i,0)}}
  if(details.includes('mud'))for(let i=0;i<18;i++){const x=Math.sin(i*2.4)*(4+i%9),z=Math.cos(i*2.4)*(4+i%9);if(inside(x,z))f('cylinder',x,g(x,z)+.017,z,.65+i%3*.24,.025,.5+i%4*.19,'#64452f',i,13)}
  if(details.includes('mini')||details.includes('magnet')||details.includes('repulse'))for(const q of s.players||[]){if(!q.active||!inside(q.x,q.z)||s.rule.flip)continue;
    const r=details.includes('mini')?1:1.55;f('ring',q.x,g(q.x,q.z)+.058,q.z,r*2,.09,r*2,details.includes('repulse')?'#ff8fd6':'#a7c7ff',t,2)}
  if(details.includes('void'))for(let i=0;i<16;i++){const a=i*.392+t*.7,r=2.3+(i%4)*.55;f('crystal',Math.cos(a)*r,.6+.16*Math.sin(t+i),Math.sin(a)*r,.13,.24,.13,'#c5a5ff',a,2)}
  // Multiplayer magnetic field lines reveal which other characters are within force range.
  if(s.rule?.magnet||s.rule?.repulse){const ps=(s.players||[]).filter(q=>q.active);for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
    const a=ps[i],b=ps[j],dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz),range=s.rule.magnet?18:14;if(dist>range||dist<.1||Math.abs(a.y-b.y)>7)continue;
    const steps=Math.min(this.lowDetail?5:10,Math.ceil(dist)),col=s.rule.magnet?'#b9ddff':'#ffb0dd';for(let k=0;k<steps;k++){
      const u=(k+.5)/steps,arc=Math.sin(u*Math.PI)*.44,y=a.y+(b.y-a.y)*u+(s.rule.flip?-1:1)*(.70+arc),xx=a.x+dx*u,zz=a.z+dz*u;
      f('sphereLow',xx,y,zz,.07,.07,.07,col,0,9);
      const pulse=(k/steps+t*(s.rule.magnet?.85:-.85))%1;if(Math.abs(pulse)<.19)f('sphereLow',xx,y,zz,.14,.14,.14,col,0,9)
    }
  }}
  if(details.includes('cyclone')||details.includes('outward'))for(let i=0;i<(this.lowDetail?16:36);i++){
    const a=i*2.39+t*(details.includes('cyclone')?1.9:.25),rr=details.includes('outward')?2+((i*.68+t*5)%14):3+i%12,x=Math.cos(a)*rr,z=Math.sin(a)*rr;
    if(inside(x,z))f('round',x,g(x,z)+.12,z,.10,.045,.58,p.edge,details.includes('cyclone')?-a:Math.PI/2-a,9)
  }
  if(details.includes('drift'))for(let i=0;i<4;i++){const a=i*Math.PI/2+(s.special?.rotation||0)*Math.PI/2,x=Math.sin(a)*3,z=Math.cos(a)*3;if(inside(x,z)){f('box',x,g(x,z)+.09,z,.13,.06,1.05,p.edge,a,9);for(const side of [-1,1])f('box',x+side*.22*Math.cos(a)+Math.sin(a)*.37,g(x,z)+.10,z-side*.22*Math.sin(a)+Math.cos(a)*.37,.13,.06,.63,p.edge,a+side*.7,9)}}
  if(s.special?.stomp&&s.special.stomp!=='idle')for(const q of s.players||[]){if(!q.active)continue;f('ring',q.x,g(q.x,q.z)+.09,q.z,2.1,.10,2.1,s.special.stomp==='warning'?'#ffc078':'#ff725d',0,9)}
  const special=s.special||{};
  for(const q of special.zones||[]){
    const y=g(q.x,q.z),color=q.kind==='airburst'?'#b3fffd':q.kind==='boost'?'#e7ff83':q.kind==='spring'?'#9bffbe':q.phase==='warning'?'#ffb25f':q.phase==='active'?'#ffe87a':'#6d89ae';
    f('cylinder',q.x,y+.035,q.z,q.r*2,.05,q.r*2,q.kind==='airburst'?'#327b87':q.kind==='boost'?'#657d42':q.kind==='spring'?'#407d6c':q.phase==='active'?'#a56b43':'#68505a',0,q.kind==='spring'?15:12);
    f('ring',q.x,y+.074,q.z,q.r*2.03,.12,q.r*2.03,color,0,9);
    f('ring',q.x,y+.077,q.z,q.r*(1.60+.08*Math.sin(t*7)),.12,q.r*(1.60+.08*Math.sin(t*7)),color,t,2);
    if(q.kind==='airburst')for(let i=0;i<6;i++){const h=.25+((i*.72+t*2.6)%4),rr=q.r*(.64+.15*Math.sin(i+t));f('ring',q.x,y+h,q.z,rr*2,.09,rr*2,color,0,9)}
    if(q.kind==='boost'){const ang=Math.atan2(q.dx,q.dz);f('box',q.x,y+.12,q.z,.18,.08,q.r*1.15,color,ang,9);for(const side of [-1,1])f('box',q.x+q.dx*.33+side*.24*Math.cos(ang),y+.12,q.z+q.dz*.33-side*.24*Math.sin(ang),.15,.08,.75,color,ang+side*.7,9)}
    if(q.kind==='spring')for(let i=0;i<3;i++){const h=.13+i*.074+Math.sin(t*4)*.035;f('ring',q.x,y+h,q.z,q.r*(.75-i*.16),.15,q.r*(.75-i*.16),color,0,2)}
    if(q.kind==='electric'&&q.phase==='active')for(let i=0;i<6;i++){let a=i*1.047+t*5;f('round',q.x+Math.cos(a)*.58,y+.27+Math.sin(i+t*13)*.09,q.z+Math.sin(a)*.58,.65,.045,.045,'#fff5b0',-a,9,.2)}
  }
  if(special.pulse&&special.pulse.phase!=='idle'){
    const q=special.pulse,rr=q.r,warning=q.phase==='warning';
    f('ring',0,g(0,0)+.10,0,Math.max(.5,rr*2),.12,Math.max(.5,rr*2),warning?'#ffd18a':'#d1a2ff',0,9, -(s.tiltZ||0),s.tiltX||0);
    if(!warning&&rr>.28)f('ring',0,g(0,0)+.075,0,Math.max(.5,(rr-.28)*2),.12,Math.max(.5,(rr-.28)*2),'#8edfff',0,2,-(s.tiltZ||0),s.tiltX||0)
  }
  if(s.rule?.shrink){const radius=s.size;for(const a of [-1,1]){f('box',a*(radius-.18),g(a*(radius-.18),0)+.095,0,.26,.12,radius*2,'#ff8a66',0,9,-(s.tiltZ||0),s.tiltX||0);f('box',0,g(0,a*(radius-.18))+.095,a*(radius-.18),radius*2,.12,.26,'#ff8a66',0,9,-(s.tiltZ||0),s.tiltX||0)}}
 }
 character(p,s,t,me){
  if(!p.active)return;const d=this.obj.bind(this),a=p.face||0,scale=p.scale||1,flip=s.rule?.flip?-1:1,ground=p.y,knock=p.knock||0,walk=Math.min(1,Math.hypot(p.vx||0,p.vz||0)/6),stride=Math.sin(t*12+(p.x+p.z)*.2)*.22*walk;
  const skin=RP.SKINS.find(q=>q.id===p.skin)||RP.SKINS[0],main=p.skin==='runner'?p.color:skin.color,trim=p.skin==='astronaut'?'#314257':p.skin==='dino'?'#396d55':'#23394f',visor=p.skin==='astronaut'?'#bc8f3c':p.skin==='neon'?'#b2f6ff':'#213e55',accent=p.skin==='neon'?'#d7adff':p.color;
  const c=Math.cos(a),sn=Math.sin(a),anim=p.sabAnim,phase=anim?RP.clamp(anim.age/anim.duration,0,1):0,impact=anim?.kind==='push'&&anim.role==='victim',pushPose=anim?.kind==='push'&&anim.role==='actor',lift=anim?.kind==='throw'&&anim.role==='lift',release=anim?.kind==='throw'&&anim.role==='release',held=anim?.kind==='throw'&&anim.role==='held',flight=!!p.launching;
  const down=impact?Math.min(1,phase*5,(1-phase)*3):0;
  let roll=flight?phase*Math.PI*3:held?Math.sin(phase*Math.PI)*.18:impact?0:knock>.05?Math.sin(knock*2)*1.3:Math.sin(t*8)*walk*.045;
  const lean=impact?down*1.42:pushPose?Math.sin(phase*Math.PI)*.24:release?Math.sin(phase*Math.PI)*.30:lift?-.12*Math.sin(phase*Math.PI):0;
  const pivot=flight?.86:0,offset=impact?.22*down:0,cp=Math.cos(lean),sp=Math.sin(lean),cr=Math.cos(roll),sr=Math.sin(roll);
  const part=(mesh,x,y,z,sx,sy,sz,col,mat=0,pitch=0,rz=0)=>{if(this.lowDetail&&mesh==='sphere')mesh='sphereLow';const py=y-pivot,by=py*cp-z*sp,bz=py*sp+z*cp,xx=x*cr-by*sr,yy=x*sr+by*cr+pivot+offset;
    d(mesh,p.x+(xx*c+bz*sn)*scale,ground+yy*scale*flip,p.z+(-xx*sn+bz*c)*scale,sx*scale,sy*scale,sz*scale,col,a,mat,(pitch+lean)*flip+(flip<0?Math.PI:0),rz+roll)};
  if(!s.rule?.flip&&RP.floorAt(RP.getMap(s.map),p.x,p.z,s.size,s.broken||[])){const gy=p.x*(s.tiltX||0)+p.z*(s.tiltZ||0);this.shadow(p.x,gy,p.z,1.65*scale,1.25*scale,s.tiltX||0,s.tiltZ||0);if(me?.id===p.id)d('torus',p.x,gy+.06,p.z,1.45*scale,.14,1.45*scale,'#8dfdff',0,2);if(me?.sabTarget===p.id)d('ring',p.x,gy+.072,p.z,1.9*scale,.13,1.9*scale,'#ffc079',0,9)}
  // Rounded jointed legs, boots, torso, shoulder armour, hands and helmet.
  for(const side of [-1,1]){
    part('round',side*.18,.24,side*stride,.29,.43,.30,trim,3,side*stride*.9);
    part('round',side*.18,.08,side*stride+.08,.31,.20,.43,main,3);
    part('sphereLow',side*.18,.48,side*stride*.6,.29,.28,.29,trim,3);
    part('sphereLow',side*.42,1.01,0,.34,.34,.34,main,3);
    if(pushPose||release){const reach=Math.sin(Math.PI*phase);part('round',side*.44,.94,.13+reach*.22,.24,.43,.27,main,3,1.25*reach);part('sphereLow',side*.44,.92,.17+reach*.48,.23,.24,.23,trim,3)}
    else if(lift){const up=Math.sin(Math.PI*.5*phase);part('round',side*.44,1.03+up*.18,.21,.24,.43,.27,main,3,1.1+up*.75);part('sphereLow',side*.43,1.08+up*.38,.41,.23,.24,.23,trim,3)}
    else if(held||flight){part('round',side*.49,1.05,.10,.24,.43,.27,main,3,-.55,side*.6);part('sphereLow',side*.65,.94,.13,.23,.24,.23,trim,3)}
    else{part('round',side*.47,.79,-side*stride*.8,.24,.43,.27,main,3,-side*stride);part('sphereLow',side*.48,.56,-side*stride,.23,.24,.23,trim,3)}
  }
  part('round',0,.77,0,.71,.64,.5,main,3);
  part('round',0,.80,.265,.47,.35,.08,trim,3);for(const side of [-1,1]){part('round',side*.24,.89,.23,.065,.24,.065,accent,2);part('round',side*.18,.13,.23,.19,.065,.13,trim,3)}part('round',0,.84,.31,.28,.085,.04,accent,2);
  part('round',0,.53,0,.65,.17,.51,trim,3);
  part('sphere',0,1.28,0,.8,.76,.76,main,3);
  // Curved opaque visor, highlight and side headset caps.
  part('sphere',0,1.3,.257,.63,.36,.25,visor,3);
  part('round',0,1.36,.391,.36,.047,.03,'#e0f7ff',2);
  for(const side of [-1,1]){part('sphereLow',side*.38,1.29,0,.18,.26,.25,trim,3);part('sphereLow',side*.45,1.29,0,.07,.14,.14,accent,2)}
  if(p.skin==='astronaut'){part('round',0,.88,-.39,.58,.64,.31,'#dee7f1',3);part('cylinder',-.19,.9,-.53,.1,.48,.1,'#6d8fa8',0)}
  if(p.skin==='robot'){part('round',0,1.31,0,.77,.62,.67,main,3);part('round',0,1.31,.37,.61,.23,.09,trim,3);for(const side of [-1,1])part('sphereLow',side*.15,1.33,.435,.11,.11,.06,'#ffd891',2);part('round',0,.85,-.37,.48,.48,.22,'#697c85',3)}
  if(p.skin==='dino'){part('round',0,1.21,.38,.54,.24,.47,'#80e2a2',0);part('sphereLow',0,.60,-.50,.24,.25,.55,main,0);part('round',0,.77,.26,.44,.49,.11,'#e1d29a',0);for(let i=0;i<3;i++)part('cone',0,1.67-i*.20,-.20-i*.11,.18,.22,.18,'#397767')}
  if(p.skin==='knight'){part('round',0,1.27,0,.82,.76,.76,main,3);part('round',0,1.29,.40,.62,.32,.09,'#41526c',3);part('round',0,1.3,.456,.06,.22,.03,'#bef5ff',2);part('round',0,.86,-.38,.6,.62,.16,'#514774',0)}
  if(p.skin==='neon'){part('torus',0,1.55,0,.72,.16,.72,'#e6bbff',2);part('round',0,.8,-.34,.39,.39,.06,'#fac4ff',2)}
  if(flight){for(let i=1;i<=3;i++){const dist=i*.43;this.fx('crystal',p.x-(p.vx||0)*dist*.04,p.y+.5*flip,p.z-(p.vz||0)*dist*.04,.12,.19,.12,'#ffc27b',t+i,9)}}
  if(p.inv>.5)part('torus',0,.25,0,1.35,.20,1.35,'#9bfcff',2,t*.25);
  if(s.settings?.game==='team')part('round',0,.9,-.28,.45,.28,.07,p.team===0?'#50a9ff':'#ff777d',2);
  if(s.rule?.doubleJump&&!p.grounded){part('torus',0,.055,0,1.15,.085,1.15,'#9bffcc',2)}
  if(me?.id===p.id)part('cone',0,2.03,0,.24,.32,.24,'#c6ffff',2,Math.PI);
  this.labels.push({id:p.id,name:p.name,emote:p.emote,bot:p.bot,me:me?.id===p.id,team:p.team,color:p.color,x:p.x,y:p.y+2.35*scale*flip,z:p.z})
 }
 burst(x,y,z,color,count=14){if(this.lowDetail)count=Math.floor(count*.5);for(let i=0;i<count&&this.particles.length<150;i++){let a=Math.random()*6.283,v=1+Math.random()*4;this.particles.push({x,y,z,vx:Math.cos(a)*v,vy:1+Math.random()*4,vz:Math.sin(a)*v,life:.45+Math.random()*.4,color})}}
 effects(s,dt,t,menu){
  if(!menu){const ids=new Set((s.cores||[]).map(c=>c.id));if(this.lastRound===s.round&&this.prevMap===s.map){
    for(const p of s.players||[]){const old=this.oldPlayers.get(p.id);if(old&&p.active&&p.score>old.score)this.burst(p.x,p.y+.5,p.z,'#ffd47d',10);if(old&&p.active&&p.sabAnim?.role==='release'&&old.sabAnim?.role!=='release')this.burst(p.x,p.y+.9,p.z,'#ffc985',13);if(old&&p.active&&p.knock>old.knock+.4)this.burst(p.x,p.y+.4,p.z,'#ffbd91',12);if(old&&p.active&&p.dash>old.dash+.30)this.burst(p.x,p.y+.4,p.z,p.color,16);if(old&&old.active&&!p.active)this.burst(old.x,old.y,old.z,'#ff967f',17)}
  }this.oldPlayers=new Map((s.players||[]).map(p=>[p.id,{...p}]));this.oldCoreIds=ids;this.lastRound=s.round;this.prevMap=s.map}
  for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life-=dt;if(p.life<=0){this.particles.splice(i,1);continue}p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=5*dt;const sz=.11+p.life*.12;this.obj('sphereLow',p.x,p.y,p.z,sz,sz,sz,p.color,t,2)}
 }
 render(state,me,time,dt,menu=false,spectator=false){
  this.resize();this.lowDetail=this.quality==='low'||(this.quality==='auto'&&this.qualityFactor<.82);const gl=this.gl,map=this.themedMap(RP.getMap(state.map),state.rule,dt);this.batches.clear();this.shadows.clear();this.visualBatches.clear();this.ghostBatches.clear();this.occludedCount=0;this.labels=[];this.drawCalls=0;this.camera(state,me,time,dt,menu,spectator);
  this.occlusionMode=true;this.scenery(map,time);this.occlusionMode=false;this.arena({...state,me},map,time);this.environmentFX(state,map,time);for(const p of state.players||[])this.character(p,state,time,me);this.effects(state,dt,time,menu);
  this.shadowPass();gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);this.sky(map,time);gl.useProgram(this.program);gl.uniformMatrix4fv(this.u.VP,false,this.vp);gl.uniform3fv(this.u.Eye,this.eye);gl.uniform3fv(this.u.Fog,this.color(map.palette.fog));gl.uniform3fv(this.u.Light,map.id==='volcano'?[1.1,.84,.72]:map.id==='ice'?[.86,1.04,1.1]:[1.04,1.05,1.08]);gl.uniform1f(this.u.Time,time);gl.uniform1f(this.u.Atmos,map.atmos||0);gl.uniform1f(this.u.Detail,this.lowDetail?0:1);gl.uniform2f(this.u.Flow,state.special?.flow?.x||0,state.special?.flow?.z||0);
  this.flush(this.batches);this.flush(this.visualBatches);this.flush(this.shadows,true);this.flush(this.ghostBatches,true);return this.labels.map(p=>({...p,point:this.project(p.x,p.y,p.z)})).filter(p=>p.point)
 }
};
