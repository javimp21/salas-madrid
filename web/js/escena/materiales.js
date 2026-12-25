// Sombreador único de las salas: materiales procedurales, hasta 16 luces y reflejo del suelo.
import { CIELO } from '../ciudad/atmosfera.js';

export const VS = `layout(location=0) in vec3 aP;layout(location=1) in vec2 aU;layout(location=2) in vec3 aN;layout(location=3) in uint aM;layout(location=4) in vec4 aC;layout(location=5) in vec4 aX;
uniform mat4 uVP;uniform float uEspejo;out vec3 vP;out vec2 vU;out vec3 vN;flat out int vM;out vec4 vC;out vec4 vX;
#ifdef INST
layout(location=6) in vec4 aI;layout(location=7) in vec4 aJ;
#endif
void main(){vec3 p=aP;vec3 n=aN;vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a);
#ifdef INST
float c=cos(aI.w),s=sin(aI.w);p.xy=mat2(c,s,-s,c)*p.xy;n.xy=mat2(c,s,-s,c)*n.xy;p+=aI.xyz;vC.rgb*=aJ.rgb;
#endif
vP=p;vU=aU;vN=n;vM=int(aM);vX=aX;if(uEspejo>.5)p.z=-p.z;gl_Position=uVP*vec4(p,1);}`;

export const VS_SOMBRA = `layout(location=0) in vec3 aP;layout(location=3) in uint aM;uniform mat4 uVP;
#ifdef INST
layout(location=6) in vec4 aI;
#endif
void main(){vec3 p=aP;
#ifdef INST
float c=cos(aI.w),s=sin(aI.w);p.xy=mat2(c,s,-s,c)*p.xy;p+=aI.xyz;
#endif
gl_Position=uVP*vec4(p,1);if(aM==8u||aM==21u||aM==23u||aM==9u)gl_Position=vec4(0,0,-9,1);}`;
export const FS_SOMBRA = 'void main(){}';

export const FS = `${CIELO}
in vec3 vP;in vec2 vU;in vec3 vN;flat in int vM;in vec4 vC;in vec4 vX;out vec4 o;
uniform sampler2D uAtlas,uRef;uniform sampler2DShadow uSombra;
uniform vec3 uOjo;uniform int uNL;uniform vec4 uLP[16];uniform vec4 uLC[16];uniform vec4 uLD[16];uniform int uNS;uniform mat4 uSM[4];
uniform vec3 uAlto,uBajo,uBruma;uniform float uDens,uExt,uHayRef,uEspejo;uniform vec3 uSolDir,uSolCol;uniform vec2 uRes;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float rd(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return rd(p)*.5+rd(p*2.03+7.1)*.27+rd(p*4.1+3.7)*.15+rd(p*8.3+1.9)*.08;}
float ln(float x,float a,float w){float d=abs(fract(x)-.5);return smoothstep(.5-a-w,.5-a+w*.2,d);}
float somb(int i,vec3 p){vec4 q=uSM[i]*vec4(p,1);vec3 s=q.xyz/q.w;if(q.w<=0.||any(greaterThan(abs(s),vec3(1))))return 1.;s=s*.5+.5;vec2 b=vec2(i&1,i>>1)*.5;s.z-=.0009;
 float t=0.;vec2 e=vec2(.5/float(textureSize(uSombra,0).x));for(int k=0;k<4;k++){vec2 d=vec2(k&1,k>>1)*2.-1.;t+=texture(uSombra,vec3(clamp(s.xy*.5+d*e*1.3,vec2(.002),vec2(.498))+b,s.z));}return t*.25;}
void main(){
 if(uEspejo>.5&&vP.z<.03)discard;
 vec3 N=normalize(vN),V=normalize(uOjo-vP);if(gl_FrontFacing==(uEspejo>.5))N=-N;vec2 q=vU;float fw=max(length(dFdx(q)),length(dFdy(q)))+1e-5;
 float F1=clamp(1.-fw*14.,0.,1.),F2=clamp(1.-fw*70.,0.,1.),F3=clamp(1.3-fw*400.,0.,1.),F4=clamp(1.4-fw*60.,0.,1.);
 vec3 c=vC.rgb;float k=vC.a,r=vX.x,mt=vX.y,e=vX.z*vX.z*25.*(vX.w>.5?mix(.12,1.,uNoche):1.),H=0.,al=1.,tr=0.,aoM=1.;int m=vM;
 if(m==0){float n=fb(q*3.);c*=.9+.2*n;H=n*.003*F1;}
 else if(m==1){float w=mix(.06,.34,k);float id=floor(q.x/w);float s=h1(vec2(id,3.));float g=fb(vec2(q.x*34.,q.y*1.7+s*31.));c*=mix(1.,.72+.42*s,.9)*mix(1.,.7+.55*g,F1);float l=ln(q.x/w,.018*.1/w,fw/w);c*=1.-.72*l;H=-l*.006*F3+g*.0014*F2;r=mix(r,r*.8+.2*g,F1);}
 else if(m==2){vec2 b=vec2(.245,.072);float fl=floor(q.y/b.y);vec2 p=vec2(q.x/b.x+mod(fl,2.)*.5,q.y/b.y);vec2 id=vec2(floor(p.x),fl);float s=h1(id);float j=max(ln(p.x,.025,fw/b.x),ln(p.y,.075,fw/b.y));c*=.62+.62*s+.16*rd(q*60.)*F2;c=mix(c,vec3(.30,.27,.24)*mix(.5,1.,k),j*.85);H=(1.-j)*.007*F4+rd(q*50.)*.002*F2;r=.9;}
 else if(m==3){float n=fb(q*1.3),g=fb(q*14.);c*=.66+.5*n+.16*g*F1;float ve=smoothstep(.45,.9,rd(vec2(q.x*5.,q.y*.35)));c*=1.-.28*ve;if(k>.4){float w=.21;float s=h1(vec2(floor(q.x/w),1.));float l=ln(q.x/w,.03,fw/w);float ve2=rd(vec2(q.x*46.,q.y*2.6+s*9.));c*=(.84+.26*s)*(1.-.45*l)*mix(1.,.8+.4*ve2,F1);H=(s*.006-l*.012+ve2*.0035)*F4;}H+=g*.003*F2;r=.88;}
 else if(m==4){float n=rd(vec2(q.x*4.,q.y*160.));c*=.88+.24*n*F2+.1*fb(q*2.);r=clamp(r+n*.12*F2-.04,.05,1.);}
 else if(m==5){float n=rd(q*220.)*F2+fb(q*5.)*.6;c*=.8+.32*n;H=rd(q*150.)*.001*F2;r=.95;}
 else if(m==6){float w=mix(.1,.62,k);vec2 p=q/w;float s=h1(floor(p));float j=max(ln(p.x,.0035/w,fw/w),ln(p.y,.0035/w,fw/w));c*=(.88+.2*s)*(.93+.14*fb(q*6.));c*=1.-.55*j;H=-j*.003*F3;r=mix(r,.9,j);}
 else if(m==7){float n=fb(q*.8),g=fb(q*5.);c*=.72+.5*n;r=clamp(r+.26*(g-.42)+.18*(n-.5),.06,1.);c*=1.-.18*smoothstep(.6,.72,rd(q*2.3))*F1;}
 else if(m==8){}
 else if(m==9){vec4 t=texture(uAtlas,q);if(t.a<.35)discard;c*=t.rgb;}
 else if(m==10){float w=.11,L=1.2;float id=floor(q.x/w);float o1=h1(vec2(id,7.));vec2 p=vec2(q.x/w,q.y/L+o1*7.);float s=h1(vec2(id,floor(p.y)));float g=fb(vec2(q.x*40.,q.y*2.+s*37.));float j=max(ln(p.x,.012,fw/w),ln(p.y,.0014,fw/L));c*=(.62+.66*s)*mix(1.,.72+.5*g,F1);c*=1.-.6*j*F1;float u=fb(q*1.1);c*=.8+.36*u;H=(-j*.002+g*.0006)*F3;r=clamp(r+.24*(u-.5)+.14*g*F1,.08,1.);}
 else if(m==11){float n=fb(q*1.1),g=rd(q*90.)*.6+rd(q*190.)*.4;c*=.72+.45*n;c*=mix(1.,.62+.8*g,F2);H=g*.004*F2;r=clamp(r-.25*smoothstep(.55,.75,n),.2,1.);}
 else if(m==12){if(k>.5){vec2 b=vec2(.62,.41);float fl=floor(q.y/b.y);vec2 p=vec2(q.x/b.x+mod(fl,2.)*.5,q.y/b.y);float s=h1(vec2(floor(p.x),fl));float j=max(ln(p.x,.007,fw/b.x),ln(p.y,.011,fw/b.y));c*=(.8+.32*s)*(.84+.3*fb(q*3.))*mix(1.,.8+.4*rd(q*130.),F2);c*=1.-.5*j;H=-j*.005*F1;}else{vec2 p=q/.2;vec2 f=fract(p*3.)-.5;float t=smoothstep(.45,.33,length(f));float j=max(ln(p.x,.02,fw*5.),ln(p.y,.02,fw*5.));c*=(.84+.2*h1(floor(p)))*(.78+.3*fb(q*1.6))*mix(1.,.72+.36*t,F1);c*=1.-.45*j*F1;H=t*.004*F1;}r=.85;}
 else if(m==13){float w=.085;float p=fract(q.y/w);float s=sin(p*3.14159);H=s*.012*F1;c*=mix(.8,.55+.5*s,F1)*(.86+.24*fb(q*vec2(1.,.6)));r=.5;}
 else if(m==14){tr=.75;float n=rd(vec2(q.x*30.,q.y*6.));c*=.6+.7*n;r=.6;}
 else if(m==15){float n=rd(q*260.)*F2;c*=.72+.5*n+.2*fb(q*2.);H=n*.002;r=1.;}
 else if(m==16){float s=step(.5,fract(q.x/.32));if(k>.5)c=mix(c,vec3(.82,.77,.66),s);c*=.86+.2*fb(q*4.);H=sin(q.x*9.)*.004;tr=.35;r=.9;}
 else if(m==17){float n=fb(q*.7),g=fb(q*9.);c*=.8+.3*n+.1*g*F1;float ve=smoothstep(.5,.95,rd(vec2(q.x*3.1,q.y*.22)));c*=1.-.2*ve;if(k>.6){vec2 b=vec2(1.1,.46);float fl=floor(q.y/b.y);float j=max(ln(q.x/b.x+mod(fl,2.)*.5,.008,fw/b.x),ln(q.y/b.y,.02,fw/b.y));c*=1.-.38*j;H=-j*.012*F1;}c*=mix(.72,1.,smoothstep(0.,1.1,vP.z+.4*n));H+=g*.0028*F1;r=.93;}
 else if(m==18){float a=q.x*17.+sin(q.x*3.3)*2.2+rd(vec2(q.x*2.,q.y*.5))*1.6;float s=sin(a);float s2=sin(a*2.3+1.);H=(s*.045+s2*.012);c*=.42+.42*(s*.5+.5)+.2*(s2*.5+.5);aoM=.6+.4*(s*.5+.5);r=.72;tr=.15;}
 else if(m==19){float a=q.y*26.+sin(q.x*5.1)*2.4+sin(q.x*2.3+1.)*3.+rd(q*3.)*2.;float s=sin(a)*.5+.5;H=s*.018*F1;float n=pow(1.-s,3.);c*=.25+.5*s;c+=vC.rgb*n*(3.+4.*rd(q*vec2(9.,30.)))*k;r=.25;}
 else if(m==20){vec2 id=floor(vX.xy*255.+.5);float s=h1(id+vec2(1.7,9.2));float enc=step(1.-k,s)*uNoche;vec2 f=q;float mar=max(ln(f.x,.045,.01),max(step(.955,f.y),step(f.y,.045)));float cu=smoothstep(.0,.05,abs(f.x-.5)-(.08+.3*h1(id+4.)))*(.75+.25*sin(f.x*90.));
   vec3 R=reflect(-V,N);vec3 re=uExt>.5?cielo(vec3(R.xy,max(R.z,.03))):uAlto;float fr=.06+.94*pow(1.-max(dot(N,V),0.),5.);
   vec3 luz=mix(vec3(1.,.62,.3),vec3(1.,.8,.56),h1(id+8.))*(.45+.5*h1(id+2.));vec3 in_=mix(vec3(.018,.02,.026),luz*mix(1.,.55,cu)*mix(.7,1.1,f.y),enc);in_=mix(in_,vec3(.16,.15,.14)*(uAlto+.15),cu*(1.-enc)*.5);
   if(mar>.5){c=vC.rgb*(.8+.2*rd(q*9.));r=.6;}else{o=vec4(in_*1.6+re*fr*1.1,1);float d=length(uOjo-vP);if(uExt>.5)o.rgb=niebla(o.rgb,vP,uOjo,uDens);return;}}
 else if(m==21){float w=.115;float al2=step(abs(fract(q.x/w)-.5),.075);float ra=step(q.y,.035)+step(k*4.-.05,q.y)+step(abs(q.y-.14),.012)+step(abs(q.y-(k*4.-.16)),.012);vec2 a=vec2((fract(q.x/(w*2.))-.5)*w*2.,q.y-k*2.);ra+=step(abs(length(a)-.075),.012);al2=max(al2,min(ra,1.));if(al2<.5)discard;r=.5;mt=.5;}
 else if(m==22){float fr=.04+.96*pow(1.-abs(dot(N,V)),4.);vec3 R=reflect(-V,N);vec3 re=uExt>.5?cielo(vec3(R.xy,max(R.z,.02))):mix(uBajo,uAlto,R.z*.5+.5)*1.5;al=clamp(k*.5+fr*.75,0.,1.);c=mix(c*k,re,fr);vec3 es=vec3(0);for(int i=0;i<uNL;i++){vec3 L=uLP[i].xyz-vP;float d2=dot(L,L);L/=sqrt(d2);es+=uLC[i].rgb*uLC[i].w/(d2+.5)*pow(max(dot(normalize(L+V),N),0.),180.)*6.;}o=vec4(c+es,al);return;}
 else if(m==23){vec4 t=texture(uAtlas,q);if(t.a<.12)discard;o=vec4(t.rgb*vC.rgb*e*t.a,1);if(uExt>.5)o.rgb=niebla(o.rgb,vP,uOjo,uDens);return;}
 else if(m==24){float f=pow(1.-abs(dot(N,V)),1.5);c=c*(.35+1.6*f);tr=.9;r=.12;}
 else if(m==25){vec2 p=q*34.;vec2 i=floor(p);float s=h1(i);float d=length(fract(p)-.5-(vec2(h1(i+3.),h1(i+5.))-.5)*.5);float g=smoothstep(.42,.3,d)*step(.35,s);c=mix(c,c*mix(.45,1.7,h1(i+9.)),g*F1);c*=.9+.16*fb(q*2.);r=clamp(r+.1*fb(q*7.),.08,1.);}
 else if(m==26){vec2 b=vec2(mix(.5,1.4,k),mix(.3,.62,k));float fl=floor(q.y/b.y);vec2 p=vec2(q.x/b.x+mod(fl,2.)*.5,q.y/b.y);float s=h1(vec2(floor(p.x),fl));float j=max(ln(p.x,.005/b.x,fw/b.x),ln(p.y,.005/b.y,fw/b.y));float g=rd(q*70.);c*=(.82+.26*s)*(.84+.24*fb(q*4.))*mix(1.,.76+.5*g,F2);c*=1.-.45*j;H=(-j*.007+g*.001)*F3;}
 else if(m==27){vec2 p=q/mix(.018,.06,k);vec2 f=fract(p)-.5;float g=smoothstep(.34,.28,length(f))*clamp(1.-fw*22.,0.,1.);c*=mix(.72,1.-.88*g,clamp(1.-fw*20.,0.,1.));}
 else if(m==28){float a=q.y/.09+sin(q.x*7.)*.3;float s=fract(a+.25*rd(vec2(q.x*9.,floor(a)*3.)));c*=.5+.6*s*(.75+.4*rd(q*40.));H=s*.012*F1;r=.95;}
 else if(m==30){vec2 p=fract(q/.02)-.5;c*=mix(1.,smoothstep(.55,.25,length(p))*1.6,clamp(1.-fw*90.,0.,1.));}
 else if(m==31){float n=fb(q*3.),g=rd(q*40.);c*=.55+.6*n+.3*g*F2;H=(n*.03+g*.006)*F1;r=1.;}
 else if(m==32){float s=sin(q.x/.19*6.2832);H=s*.02*F1;c*=(.8+.2*s*F1)*(.82+.3*fb(q*vec2(2.,.5)));r=.45;}
 else if(m==33){vec3 T=normalize(cross(vec3(0,0,1),N)),d=-V;vec3 r3=vec3(dot(d,T),d.z,max(-dot(d,N),.05));vec3 p0=vec3(q,0.);float D=2.9,tp=1e5;tp=D/r3.z;if(r3.y<0.)tp=min(tp,(-.25-p0.y)/r3.y);else tp=min(tp,(2.75-p0.y)/r3.y);vec3 h=p0+r3*tp;
   float lx=fract(h.x/1.25)-.5;float gl=exp(-lx*lx*9.)*exp(-pow(h.y-1.75,2.)*1.1);vec3 w=vC.rgb*mix(.16,1.25,gl)*mix(1.,.55,h.z/D);
   if(h.z>D-.02){float fi=fract(h.y/.42),bo=fract(h.x/.105),id=h1(vec2(floor(h.x/.105),floor(h.y/.42)));float est=step(.75,h.y)*step(h.y,2.1)*step(.22,fract(h.x/3.3+.3));vec3 bc=mix(vec3(.25,.4,.18),mix(vec3(.6,.25,.08),vec3(.75,.68,.5),step(.6,id)),step(.35,id));float b=step(abs(bo-.5),.28)*step(fi,.5+.3*id)*est;w=mix(w,w*bc*2.2+bc*.12*vC.rgb,b);w*=1.-.6*est*step(.93,fi);}else if(h.y<0.)w*=.5+.3*step(.5,fract(h.x*1.6+floor(h.z*1.6)*.5));else if(h.y>2.7)w*=.35;
   vec2 pl=p0.xy+r3.xy/r3.z*.95;float k1=floor(pl.x/.85),s1=h1(vec2(k1,floor(vX.x*255.)));vec2 g=vec2((fract(pl.x/.85)-.5)*.85+(s1-.5)*.2,pl.y);float hh=1.02+.28*s1;float cab=length((g-vec2(0,hh))*vec2(1.18,1.));float cu=length(max(abs(g-vec2(0,hh-.55))-vec2(.11,.3),0.));float si=max(smoothstep(.115,.1,cab),smoothstep(.12,.1,cu))*step(1.-k,s1);w=mix(w,vC.rgb*.045,si*.93);
   vec2 pb=p0.xy+r3.xy/r3.z*1.6;vec2 lb=vec2((fract(pb.x/1.25)-.5)*1.25,pb.y-1.82);w+=vC.rgb*vec3(1.,.8,.55)*(smoothstep(.07,.05,length(lb))*7.+.05/(dot(lb,lb)+.05)*.35);
   vec3 R=reflect(-V,N);float fr=.05+.95*pow(1.-max(dot(N,V),0.),5.);o=vec4(w*e+(uExt>.5?cielo(vec3(R.xy,max(R.z,.03))):uAlto)*fr,1);if(uExt>.5)o.rgb=niebla(o.rgb,vP,uOjo,uDens);return;}
 vec3 dx=dFdx(vP),dy=dFdy(vP);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 g3=sign(det)*(dFdx(H)*r1+dFdy(H)*r2);vec3 N2=abs(det)*N-g3*1.2;float n2=dot(N2,N2);if(n2>1e-30)N=N2*inversesqrt(n2);
 if(m==8){float f=max(dot(N,V),0.);o=vec4(c*e*(.75+.25*f),1);if(uExt>.5)o.rgb=niebla(o.rgb,vP,uOjo,uDens);return;}
 vec3 f0=mix(vec3(.04),c,mt),df=c*(1.-mt);float a=max(r*r,.004),a2=a*a,nv=max(dot(N,V),1e-3);
 vec3 lu=vec3(0),es=vec3(0);
 for(int i=0;i<uNL;i++){vec3 L=uLP[i].xyz-vP;float d2=dot(L,L),R=uLP[i].w;float w=d2/(R*R);if(w>=1.)continue;float at=(1.-w*w);at=at*at/(d2+.06);L*=inversesqrt(d2);float cc=uLD[i].w;bool rel=cc<-1.5;
  if(cc>-1.){float s=dot(-L,uLD[i].xyz);s=smoothstep(cc,mix(cc,1.,.45),s);if(s<=0.)continue;at*=s;}
  float nl=dot(N,L);float di=rel?(nl*.5+.5)*(nl*.5+.5):max(nl,0.);if(tr>0.)di=mix(di,max(di,abs(nl)*.8+.15),tr);if(di<=0.)continue;if(i<uNS&&uExt<.5)at*=somb(i,vP);
  vec3 C=uLC[i].rgb*uLC[i].w*at;lu+=C*di;
  if(!rel&&nl>0.){vec3 h=normalize(L+V);float nh=max(dot(N,h),0.),vh=max(dot(V,h),0.);float D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)+1e-7);float kk=(r+1.)*(r+1.)/8.;float G=1./((nv*(1.-kk)+kk)*(nl*(1.-kk)+kk)*4.);es+=C*min(D*G,60.)*(f0+(1.-f0)*pow(1.-vh,5.))*nl;}}
 if(uExt>.5){float nl=dot(N,uSolDir);float di=max(nl,0.);if(tr>0.)di=mix(di,abs(nl),tr*.8);if(di>0.){float s=somb(0,vP+N*.03);vec3 C=uSolCol*s;lu+=C*di;vec3 h=normalize(uSolDir+V);float nh=max(dot(N,h),0.);float D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)+1e-7);es+=C*min(D,40.)*.25*(f0+(1.-f0)*pow(1.-max(dot(V,h),0.),5.))*di;}}
 vec3 am=mix(uBajo,uAlto,N.z*.5+.5)*aoM;vec3 col=df*(lu+am)+es;
 vec3 fr=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.);vec3 Rf=reflect(-V,N);
 vec3 env=uExt>.5?mix(uBajo*.6,cielo(vec3(Rf.xy,max(Rf.z,.02))),smoothstep(-.15,.2,Rf.z)):mix(uBajo,uAlto,Rf.z*.5+.5);
 if(uHayRef>.5&&vP.z<.02&&vN.z>.9){vec2 s=gl_FragCoord.xy/uRes+N.xy*vec2(.05,.09);env=textureLod(uRef,s,clamp(r*7.5,0.,6.)).rgb;fr*=mix(1.6,.55,r);}
 col+=env*fr*(1.-r*.55);col+=vC.rgb*e;
 float d=length(uOjo-vP);if(uExt>.5)col=niebla(col,vP,uOjo,uDens);else col=mix(col,uBruma,1.-exp(-d*uDens));if(!(dot(col,col)<1e8))col=vec3(0);o=vec4(col,al);}`;

/** Haz de luz: cono aditivo con borde suave y polvo. */
export const HAZ = ['layout(location=0) in vec3 aP;layout(location=1) in vec4 aC;layout(location=2) in vec3 aA;layout(location=3) in vec3 aD;uniform mat4 uVP;out vec3 vP;out vec4 vC;out vec3 vA;out vec3 vD;void main(){vP=aP;vC=aC;vA=aA;vD=aD;gl_Position=uVP*vec4(aP,1);}',
`in vec3 vP;in vec4 vC;in vec3 vA;in vec3 vD;out vec4 o;uniform vec3 uOjo;uniform float uK;
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}float r3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 V=normalize(uOjo-vP);float l=length(vD);vec3 D=vD/l;float t=clamp(dot(vP-vA,D)/l,0.,1.);vec3 n=normalize(vP-vA-D*dot(vP-vA,D));vec3 W=normalize(V-D*dot(V,D));float b=abs(dot(n,W));float s=pow(b,2.6)*pow(1.-t,1.35)*smoothstep(0.,.03,t);s*=.55+.7*r3(vP*vec3(1.3,1.3,.9))*r3(vP*3.1+4.);s*=smoothstep(.4,2.5,length(uOjo-vP));if(!(s<1e4))s=0.;o=vec4(vC.rgb*vC.a*s*uK,0);}`];
