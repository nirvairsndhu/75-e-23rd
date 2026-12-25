// Minimal WebGL2 renderer: photo-textured true-scale surfaces + depth-sorted furniture splats.
// World units are metres: E (east), N (north), U (up).
const V = {
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  norm:a=>{const l=Math.hypot(...a);return a.map(v=>v/l)}
};
function program(gl,vs,fs){
  const p=gl.createProgram();
  for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp int;'+s);gl.compileShader(o);
    if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));gl.attachShader(p,o);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
  for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name.replace('[0]','')]=gl.getUniformLocation(p,a.name)}
  return {p,u};
}
const SORT_SRC=`let P,N;onmessage=e=>{const d=e.data;if(d.pos){P=d.pos;N=P.length/3;return}
const [cx,cy,cz,fx,fy,fz]=d.cam,B=4096,D=new Float32Array(N),c=new Uint32Array(B+1);let lo=1e9,hi=-1e9;
for(let i=0;i<N;i++){const q=(P[3*i]-cx)*fx+(P[3*i+1]-cy)*fy+(P[3*i+2]-cz)*fz;D[i]=q;if(q>.05){if(q<lo)lo=q;if(q>hi)hi=q}}
const s=(B-1)/Math.max(1e-6,hi-lo);let k=0;const b=new Uint16Array(N);
for(let i=0;i<N;i++)if(D[i]>.05){b[i]=B-1-((D[i]-lo)*s|0);c[b[i]+1]++;k++}
for(let i=0;i<B;i++)c[i+1]+=c[i];const o=new Uint32Array(k);for(let i=0;i<N;i++)if(D[i]>.05)o[c[b[i]]++]=i;postMessage(o,[o.buffer])}`;

class Scene{
  constructor(canvas,data){
    const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    if(!gl)throw new Error('WebGL2 is not available in this browser');
    this.canvas=canvas;this.d=data;this.mix=0;
    this.mesh=program(gl,`in vec3 a;in vec3 c;in vec2 t,e;in float g;uniform mat4 m;out vec2 v,w;out vec3 k;flat out int p;void main(){v=t;w=e;k=c;p=int(g);gl_Position=m*vec4(a,1.);}`,
     `uniform sampler2D T0,T1,C0,C1;uniform float inf;in vec2 v,w;in vec3 k;flat in int p;out vec4 o;void main(){if(dot(w,w)>1.)discard;if(p==2){o=vec4(k,1.);return;}vec3 c=p==0?texture(T0,v).rgb:texture(T1,v).rgb;
      if(inf>0.){float h=p==0?texture(C0,v).r:texture(C1,v).r;c=mix(c,mix(vec3(.10,.36,.95),c,.25),inf*(1.-smoothstep(.3,.7,h)));}o=vec4(c,1.);}`);
    this.spl=program(gl,`uniform highp usampler2D D;uniform mat4 m;uniform vec3 lo,hi,eye,cc[14];in uint id;in vec2 q;out vec2 v;out vec3 c;
      void main(){ivec2 k=ivec2(int(id%1024u),int(id/1024u));uvec4 a=texelFetch(D,k,0);
      vec3 P=lo+(hi-lo)*vec3(float(a.x&65535u),float(a.x>>16),float(a.y&65535u))/65535.;
      c=vec3(float((a.y>>16)&255u),float(a.y>>24),float(a.z&255u))/255.;
      vec3 e0=normalize(cc[int((a.w>>8)&255u)]-P);float fade=smoothstep(-.35,.15,dot(e0,normalize(eye-P)));   // hide a splat once seen from behind its photo
      float r=fade*.0008*exp(float((a.z>>8)&255u)/255.*log(40.));vec3 n=normalize(vec3(float((a.z>>16)&255u),float(a.z>>24),float(a.w&255u))/127.5-1.);
      vec3 vd=normalize(eye-P);n=normalize(mix(n,vd,.35));if(dot(n,vd)<.0)n=normalize(n-dot(n,vd)*vd*1.0+vd*.3);
      vec3 t=normalize(abs(n.z)<.9?cross(n,vec3(0,0,1)):cross(n,vec3(1,0,0)));vec3 b=cross(n,t);v=q;
      gl_Position=m*vec4(P+(t*q.x+b*q.y)*r*1.9,1.);}`,
     `in vec2 v;in vec3 c;out vec4 o;void main(){float r=dot(v,v);if(r>1.)discard;float a=min(1.,1.25*exp(-r*2.4));o=vec4(c*a,a);}`);
    this.flat=program(gl,`in vec3 a;uniform mat4 m;void main(){gl_Position=m*vec4(a,1.);}`,`uniform vec4 c;out vec4 o;void main(){o=vec4(c.rgb*c.a,c.a);}`);
    this.pho=program(gl,`in vec2 a;uniform vec2 s;out vec2 v;void main(){v=a*vec2(.5,-.5)+.5;gl_Position=vec4(a*s,0,1);}`,`uniform sampler2D T;uniform float k;in vec2 v;out vec4 o;void main(){o=vec4(texture(T,v).rgb*k,k);}`);
    this.cc=new Float32Array(42);for(const c of data.cams)this.cc.set(c.C,c.i*3);
    this.buildMesh();this.quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    this.tmp=gl.createBuffer();
  }
  buildMesh(){
    const gl=this.gl,o=[];
    for(const q of this.d.quads){
      const [u0,v0,u1,v1]=q.uv,P=(a,b)=>q.P.map((p,i)=>p+a*q.u[i]+b*q.v[i]);
      for(const [a,b] of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]])o.push(...P(a,b),u0+(u1-u0)*a,v0+(v1-v0)*b,q.p,q.m?a*2-1:0,q.m?b*2-1:0,...(q.c||[0,0,0]));
    }
    this.nv=o.length/11;this.va=gl.createVertexArray();gl.bindVertexArray(this.va);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(o),gl.STATIC_DRAW);
    [['a',3,0],['t',2,12],['g',1,20],['e',2,24],['c',3,32]].forEach(([n,s,f])=>{const l=gl.getAttribLocation(this.mesh.p,n);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,44,f)});
    gl.bindVertexArray(null);
  }
  texture(img,mip=true,nearest=false){
    const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img);
    if(mip){gl.generateMipmap(gl.TEXTURE_2D);const e=gl.getExtension('EXT_texture_filter_anisotropic');if(e)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3)}
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;
  }
  setSplats(buf){
    const gl=this.gl,n=this.n=buf.byteLength/16,h=Math.ceil(n/1024),u=new Uint32Array(1024*h*4);u.set(new Uint32Array(buf));
    this.dt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.dt);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32UI,1024,h);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1024,h,gl.RGBA_INTEGER,gl.UNSIGNED_INT,u);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const s=new Uint16Array(buf),{lo,hi}=this.d,p=this.pos=new Float32Array(n*3);for(let i=0;i<n;i++)for(let k=0;k<3;k++)p[3*i+k]=lo[k]+(hi[k]-lo[k])*s[8*i+k]/65535;
    this.vs=gl.createVertexArray();gl.bindVertexArray(this.vs);let l=gl.getAttribLocation(this.spl.p,'q');gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
    this.ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.ib);gl.bufferData(gl.ARRAY_BUFFER,n*4,gl.DYNAMIC_DRAW);l=gl.getAttribLocation(this.spl.p,'id');gl.enableVertexAttribArray(l);gl.vertexAttribIPointer(l,1,gl.UNSIGNED_INT,0,0);gl.vertexAttribDivisor(l,1);gl.bindVertexArray(null);
    this.count=0;this.busy=false;this.w=new Worker(URL.createObjectURL(new Blob([SORT_SRC],{type:'text/javascript'})));this.w.postMessage({pos:p});
    this.w.onmessage=e=>{gl.bindBuffer(gl.ARRAY_BUFFER,this.ib);gl.bufferSubData(gl.ARRAY_BUFFER,0,e.data);this.count=e.data.length;this.busy=false;this.dirty=true};
  }
  sort(eye,f){const k=[...eye,...f];if(this.busy||!this.w)return;if(this.last&&Math.hypot(...V.sub(eye,this.last.slice(0,3)))<.03&&V.dot(f,this.last.slice(3))>.9995)return;this.last=k;this.busy=true;this.w.postMessage({cam:k})}
  // cam: {p:[E,N,U], yaw (rad, 0 = north, + = east), pitch, f (focal / width), ox, oy}
  matrix(cam,W,H){
    const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw),cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch);
    let f=[sy*cp,cy*cp,sp],r=[cy,-sy,0],u=V.cross(r,f);if(cam.R){r=cam.R[0];u=cam.R[1].map(v=>-v);f=cam.R[2]}
    this.basis={f,r,u};const n=.05,z=60,sx=2*cam.f,sY=2*cam.f*W/H,ox=cam.ox||0,oy=cam.oy||0,A=(z+n)/(z-n),B=-2*z*n/(z-n),p=cam.p,m=new Float32Array(16);
    const row=[r.map((v,i)=>v*sx+f[i]*ox),u.map((v,i)=>v*sY+f[i]*oy),f.map(v=>v*A),f];
    for(let j=0;j<4;j++){for(let i=0;i<3;i++)m[i*4+j]=row[j][i];m[12+j]=-V.dot(row[j],p)+(j===2?B:0)}return this.m=m;
  }
  ball([x,y,z,r]){ // camera-facing disc for a clear glass globe
    const {r:a,u:b}=this.basis,o=[],q=t=>[0,1,2].map(i=>[x,y,z][i]+r*(a[i]*Math.cos(t)+b[i]*Math.sin(t)));for(let i=0;i<24;i++)o.push([x,y,z],q(i*Math.PI/12),q((i+1)*Math.PI/12));return o}
  prim(mode,pts,color){const gl=this.gl;gl.useProgram(this.flat.p);gl.uniformMatrix4fv(this.flat.u.m,false,this.m);gl.uniform4f(this.flat.u.c,...color);gl.bindBuffer(gl.ARRAY_BUFFER,this.tmp);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(pts.flat()),gl.STREAM_DRAW);const l=gl.getAttribLocation(this.flat.p,'a');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,3,gl.FLOAT,false,0,0);gl.drawArrays(mode,0,pts.length)}
  draw(cam,opt={}){
    const gl=this.gl,W=this.canvas.width,H=this.canvas.height,m=this.matrix(cam,W,H);gl.viewport(0,0,W,H);gl.clearColor(.82,.86,.88,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(this.mesh.p);gl.uniformMatrix4fv(this.mesh.u.m,false,m);gl.uniform1f(this.mesh.u.inf,opt.inferred||0);
    [this.T0,this.T1,this.C0,this.C1].forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(this.mesh.u[['T0','T1','C0','C1'][i]],i)});
    gl.bindVertexArray(this.va);gl.drawArrays(gl.TRIANGLES,0,this.nv);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    if(this.dt&&this.count&&!opt.noSplats){const s=this.spl;gl.useProgram(s.p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.dt);gl.uniform1i(s.u.D,0);gl.uniformMatrix4fv(s.u.m,false,m);gl.uniform3fv(s.u.lo,this.d.lo);gl.uniform3fv(s.u.hi,this.d.hi);gl.uniform3fv(s.u.eye,cam.p);gl.uniform3fv(s.u.cc,this.cc);gl.bindVertexArray(this.vs);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.count)}
    gl.bindVertexArray(null);
    // stair glazing (thin tint + joints), positions read from the photos
    const G=(n0,n1)=>[[3.8,n0,0],[3.8,n1,0],[3.8,n0,3.03],[3.8,n0,3.03],[3.8,n1,0],[3.8,n1,3.03]];this.prim(gl.TRIANGLES,G(1.08,4.55),[.86,.93,.9,.07]);
    for(const [n,w] of [[1.08,.012],[2.31,.005],[3.39,.005],[4.55,.005]])this.prim(gl.TRIANGLES,G(n-w/2,n+w/2),[.07,.09,.09,.85]);
    for(const g of this.d.globes||[])this.prim(gl.TRIANGLES,this.ball(g),[.93,.88,.76,.16]);
    if(opt.marks)opt.marks(this);
    if(opt.photo&&opt.photo.k>0){gl.disable(gl.DEPTH_TEST);const s=this.pho;gl.useProgram(s.p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,opt.photo.t);gl.uniform1i(s.u.T,0);gl.uniform1f(s.u.k,opt.photo.k);gl.uniform2f(s.u.s,...opt.photo.s);gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);const l=gl.getAttribLocation(s.p,'a');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
    gl.depthMask(true);
    const b=this.basis;this.sort(cam.p,b.f);
  }
  ray(cam,x,y){ // x,y in 0..1 canvas; returns direction
    const W=this.canvas.width,H=this.canvas.height;this.matrix(cam,W,H);const {f,r,u}=this.basis,a=(2*x-1-(cam.ox||0))/(2*cam.f),b=(1-2*y-(cam.oy||0))/(2*cam.f*W/H);return V.norm(f.map((v,i)=>v+r[i]*a+u[i]*b));
  }
  hit(o,d){ // nearest true-scale surface
    let best=null;for(const q of this.d.quads){if(q.n.startsWith('out'))continue;const n=V.cross(q.u,q.v),k=V.dot(d,n);if(Math.abs(k)<1e-9)continue;const t=V.dot(V.sub(q.P,o),n)/k;if(t<.05||(best&&t>=best.t))continue;
      const p=o.map((v,i)=>v+t*d[i]),x=V.sub(p,q.P),a=V.dot(x,q.u)/V.dot(q.u,q.u),b=V.dot(x,q.v)/V.dot(q.v,q.v);if(a<0||a>1||b<0||b>1||(q.m&&(a-.5)**2+(b-.5)**2>.25))continue;best={t,n:q.n,p}}
    return best;
  }
}
