// Made by contracts/viewer/build-pen.cjs from contracts/viewer/viewer3.js, the 3D piece of the NFT: do not edit.
export const PEN_VERT = /* glsl */ `attribute vec3 p,n,l,c;attribute float s,r;attribute vec2 uv;varying vec2 vu;uniform mat4 vp;uniform vec4 fx;uniform vec2 mf,rs;uniform float t,sh,gh,px;uniform vec3 ld;
varying vec3 vn,vl,vc,vw;varying float vs;
float ef(float s){return s<0.?0.:s<1.5?fx.y:s<2.5?fx.z:fx.w;}
void main(){if(r>0.&&fx.x!=5.){gl_Position=vec4(0.,0.,2.,1.);return;}vec3 q=p,m=n;float e=ef(s),u=.5-.5*cos(6.2832*t);
if(e==4.)q.y+=(.5-.5*cos(6.2832*(t-s*.12)))*.4;
if(e==8.)q.x+=step(.86,fract(sin(floor(t*14.+s)*43.1)*91.3))*.12;
if(r==0.&&s>-1.5){q.z+=.6;
 if(mf.x==1.)q.y+=u*.6;
 if(mf.x==2.){float a=.09*sin(6.2832*t),C=cos(a),S=sin(a);q.xz=vec2(q.x*C+q.z*S,-q.x*S+q.z*C);m.xz=vec2(m.x*C+m.z*S,-m.x*S+m.z*C);}
 if(mf.x==3.)q*=1.+.06*u;
 q.z-=.6;}
if(r>0.)q.y+=6.5-fract(t+r)*7.;
vec4 w=vec4(q,1.);if(sh>.5){w.xyz-=ld*(w.y/ld.y);w.y=.003;}
vw=w.xyz;vn=m;vl=l;vc=c;vs=s;vu=uv;gl_Position=vp*w;if(gh>.5)gl_Position.xy+=vec2(1.2,-.8)*px*2./rs*gl_Position.w;}`
export const PEN_FRAG = /* glsl */ `precision highp float;varying vec3 vn,vl,vc,vw;varying float vs;varying vec2 vu;uniform sampler2D pt;uniform float hp;
uniform vec4 fx;uniform vec2 mf,fog,cp;uniform float t,sh,gh,px;uniform vec3 ld,bg,fb,eye,pat,k1,k2,k3;
float ef(float s){return s<0.?0.:s<1.5?fx.y:s<2.5?fx.z:fx.w;}
float h2(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
vec3 hc(vec3 c){float m=max(max(c.r,c.g),max(c.b,1.));return mix(c/m,vec3(1.),.5-.5/m);}
void main(){if(gh>.5){gl_FragColor=vec4(k2,.8);return;}if(sh>.5){gl_FragColor=vec4(bg*.3,mf.y==3.?.8:.45);return;}
vec3 k=vc;float pu=.5-.5*cos(6.2832*t);
if(abs(vs+2.)<.5){vec2 c=vw.xz*11.5;float B=fx.x;
 if(B==1.)k=mix(k,vec3(1.),.42*(1.-smoothstep(0.,60.,length(c))));
 if(B==2.)k=mix(k,vec3(1.),.2*pu);
 if(B==3.)k=mix(k,pat,.2*step(.5,fract(gl_FragCoord.y/3.)));
 if(B==4.)k+=(h2(floor(gl_FragCoord.xy))-.5)*.16;
 if(B==6.)k=mix(k,pat,.22*float(fract(c.x/6.)<.06||fract(c.y/6.)<.06));
 if(B==7.)k=mix(k,pat,.14*step(.5,fract((c.x+c.y)*.7071/6.)));
 if(B==8.)k=mix(k,pat,.16*step(length(fract(c/6.)-.5),.15));
 if(B==9.)k=mix(k,k1,.6*clamp(.5+(c.x-c.y)/110.,0.,1.));
 if(B==10.)k=mix(k,pat,.12*mod(floor(c.x/6.)+floor(c.y/6.),2.));
 if(B==11.)k*=1.-.62*smoothstep(14.,62.,length(c));
 if(B==12.)k=mix(k,vec3(1.),.4*smoothstep(6.,0.,abs(c.y-fract(t)*170.+85.)));
}else{vec3 nn=normalize(vn);float d=max(dot(nn,ld),0.),e=ef(vs),F=mf.y;
 bool X=abs(vs+1.)<.2,Bk=abs(vs+.5)<.2;
 if(hp<.5){if(F==5.&&X)k=k1;if(F==6.){if(X)k=mix(k,k2,.6);if(Bk)k=mix(k,k3,.6);}}
 if(hp>.5&&vu.x>=0.){float q=floor(texture2D(pt,vu).r*255.+.5);if(q>.5&&q<3.5)k=q<1.5?k1:q<2.5?k2:k3;}
 float cq=X?cp.x:Bk?cp.y:0.;if(cq>.5&&nn.y>-.5)k=cq<1.5?k1:cq<2.5?k2:k3;
 if(F>7.5&&F<10.5)d=step(.5,d);
 vec3 lit=k*(.5+.52*d)+(1.-k)*.1*(.5+.52*d);
 if(e==6.){vec3 m=step(vec3(.9),abs(vl));if(m.x+m.y+m.z>1.5)lit=hc(lit+k*.6+.3);}
 if(e==7.){vec3 vdir=normalize(eye-vw);lit+=pow(max(dot(reflect(-ld,nn),vdir),0.),18.)*.7+vec3(.4)*smoothstep(.08,0.,abs(fract(t)*6.-3.-(vw.x-vw.z)));}
 if(e==1.)lit=hc(lit+k*.45);
 if(e==2.)lit=hc(lit+k*.7*pu);
 if(e==3.)lit*=1.-.85*(1.-smoothstep(0.,.06,abs(t-.5)));
 if(e==5.)lit+=vec3(.55)*smoothstep(.12,0.,abs(fract(t)*6.-3.-(vw.x+vw.z)));
 if(e==8.)lit.r+=.25*step(.8,fract(sin(floor(t*14.)*12.9)*437.5));
 vec3 m=step(vec3(.9),abs(vl)),o=step(vec3(.94),abs(vl));float ed=step(1.5,m.x+m.y+m.z);
 if(F==1.)lit=hc(lit+ed*((X?k2:Bk?k1:k)*.8+.2)+(X||Bk?vec3(0.):k*.2));
 if(F==2.)lit=mix(lit,vec3(1.),.85*step(1.5,o.x+o.y+o.z));
 if(F==3.)lit*=.62+.5*d;
 vec2 g=gl_FragCoord.xy/px;vec3 m8=step(vec3(.82),abs(vl));
 if(F==9.||F==10.||F==11.)lit=mix(lit,vec3(.06),ed);
 if(F==10.)lit=mix(lit,vec3(.06),.35*step(length(fract(g/3.)-.5),.28));
 if(F==11.)lit=mix(lit,vec3(.06),.22*max(step(fract(g.x/1.8),.2),step(fract(g.y/1.8),.2)));
 if(F==13.)lit=mix(hc(lit+k*.3),vec3(.06),step(1.5,m8.x+m8.y+m8.z));
 if(F==14.){vec3 H=X?vec3(1.81,.31,.5):vec3(.5,.4,.5),a=abs(vl),w=step(H-a*H,vec3(.05)),q=step(vec3(.43),abs(fract((vl*.5+.5)*floor(H*10.+.5))-.5))*step(a,vec3(.97));
  if(w.x+w.y+w.z>1.5||q.x+q.y+q.z>0.)lit=dot(k,vec3(.21,.72,.07))<.2?lit+.14:lit*sqrt(max(lit,0.))*.62;}
 if(F==15.)lit=mix(lit,vec3(.06),.4*step(fract(g.y/1.2),.375));
 if(F==4.)lit+=(h2(floor(gl_FragCoord.xy*.7))-.5)*.18;
 k=lit;}
float f=smoothstep(fog.x,fog.y,distance(vw,eye));gl_FragColor=vec4(mix(k,fb,f),1.);}`
