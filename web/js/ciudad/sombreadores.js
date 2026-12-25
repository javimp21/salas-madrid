import { CIELO } from './atmosfera.js';

const COMUN = `uniform vec3 uOjo,uSol,uSolLuz,uAmbCielo,uAmbSuelo;uniform float uBruma;uniform sampler2D uCapas;uniform vec4 uDominio;
uniform sampler2DShadow uSombra;uniform mat4 uSombraM;uniform float uHaySombra;
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ruido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 capas(vec2 p){vec2 q=(p-uDominio.xy)/uDominio.zw;if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))return vec3(0);return texture(uCapas,q).rgb;}
float sombra(vec3 p,vec3 n){if(uHaySombra<.5)return 1.;vec4 s=uSombraM*vec4(p+n*1.6,1);vec3 q=s.xyz*.5+.5;
 vec2 b=abs(q.xy-.5);float borde=smoothstep(.5,.44,max(b.x,b.y));if(borde<=0.||q.z>1.)return 1.;
 vec2 e=1./vec2(textureSize(uSombra,0));float r=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)r+=texture(uSombra,vec3(q.xy+vec2(i,j)*e,q.z-.0006));return mix(1.,r/9.,borde);}
vec3 iluminar(vec3 alb,vec3 n,vec3 p,float ao){float s=sombra(p,n);float d=max(dot(n,uSol),0.);
 return alb*(uSolLuz*d*s+mix(uAmbSuelo,uAmbCielo,n.z*.5+.5)*ao*(1.+.35*max(dot(n.xy,normalize(uSol.xy+1e-4)),0.)));}
const vec3 FAROLA=vec3(1.,.55,.21);
`;

export const MUROS = [`layout(location=0)in vec4 aA;layout(location=1)in vec4 aB;layout(location=2)in float aS;layout(location=3)in vec2 aT;
uniform mat4 uVP;uniform vec2 uCelda;out vec3 vP;out vec3 vN;out vec2 vU;flat out vec4 vD;
void main(){float t=float(gl_VertexID&1),k=float(gl_VertexID>>1);if(mod(aT.y,2.)>.5){gl_Position=vec4(2,2,2,1);return;}
 vec2 a=aA.xy*.05,b=aB.xy*.05,d=b-a;float l=length(d);vec3 p=vec3(uCelda+mix(a,b,t),mix(aA.z,aA.w,k)*.1);
 vP=p;vN=vec3(d.y,-d.x,0)/max(l,.01);vU=vec2(t*l,(aA.w-aA.z)*.1*k);vD=vec4(l,(aA.w-aA.z)*.1,aS,aT.x);gl_Position=uVP*vec4(p,1);}`,
`${CIELO}${COMUN}in vec3 vP;in vec3 vN;in vec2 vU;flat in vec4 vD;out vec4 o;uniform float uVentanas,uComercio,uDetalle;
const vec3 PAL[10]=vec3[10](vec3(.62,.43,.24),vec3(.71,.59,.40),vec3(.42,.17,.10),vec3(.58,.36,.25),vec3(.72,.69,.61),vec3(.45,.42,.37),vec3(.66,.49,.24),vec3(.32,.13,.08),vec3(.60,.52,.42),vec3(.50,.27,.17));
void main(){vec3 n=normalize(vN);if(dot(n,uOjo-vP)<0.)n=-n;float L=vD.x,H=vD.y,s=vD.z,tipo=vD.w;float a=h1(s),b=h1(s+17.),c=h1(s+43.);
 vec3 col=PAL[int(a*9.99)]*mix(.78,1.12,b);if(tipo==5.)col=mix(col,vec3(.42,.42,.41),.7);
 float ph=3.15,z=vU.y-1.2;float planta=floor(z/ph);float paso=mix(2.3,3.7,b);float nc=max(1.,floor(L/paso));float w=L/nc;
 vec2 g=vec2(vU.x/w,z/ph);vec2 aa=fwidth(g);float lejos=smoothstep(.22,.6,max(aa.x,aa.y));vec2 f=fract(g);float cc=floor(g.x);
 float hay=step(1.7,L)*step(0.,z)*step(z,H-1.2-ph*.35);float bajo=step(planta,.5);
 vec2 semi=mix(vec2(mix(.17,.27,c),mix(.27,.36,a)),vec2(.36,.36),bajo);vec2 cen=vec2(.5,mix(.52,.46,bajo));
 vec2 q=semi-abs(f-cen);vec2 m2=smoothstep(-aa,aa,q);float vent=m2.x*m2.y*hay;vec2 mq=smoothstep(-aa,aa,q+vec2(.035,.045));float marco=mq.x*mq.y*hay-vent;
 float cob=semi.x*semi.y*4.*hay;vent=mix(vent,cob,lejos);marco*=1.-lejos;
 float forja=(1.-lejos)*hay*(1.-bajo)*step(.45,c)*step(.19,f.y)*step(f.y,.34)*smoothstep(.44,.42,abs(f.x-.5));
 float linea=(1.-lejos)*smoothstep(.06+aa.y,.03,abs(f.y-.02))*hay*.25;
 col*=.9+.2*ruido(vP.xy*.7+vP.z*.9);col*=mix(vec3(1),vec3(1.12,1.1,1.05),marco);col*=1.-forja*.55-linea;
 col=mix(col,vec3(.035,.042,.05),vent*.86);
 float ao=mix(.5,1.,smoothstep(0.,9.,vU.y))*mix(1.,.86,step(H-.5,vU.y));vec3 r=iluminar(col,n,vP,ao);
 vec3 v=normalize(vP-uOjo),rf=reflect(v,n);float fr=.08+.6*pow(1.-max(dot(-v,n),0.),4.);r+=cielo(vec3(rf.xy,abs(rf.z)))*vent*fr*(1.-uNoche*.6);
 float sp=pow(max(dot(rf,uSolReal),0.),90.);r+=uSolLuz*sp*vent*1.6*sombra(vP,n);
 float luzCalle=capas(vP.xy+n.xy*7.).r;r+=col*FAROLA*luzCalle*uNoche*(1.05*exp(-vU.y/8.)+.11);
 float viva=mix(.35,1.7,h1(s+7.));float hh=h2(vec2(cc+s*.37,planta*7.3+s*.11));float enc=step(hh,uVentanas*viva)*(1.-bajo);
 float tono=h2(vec2(hh*91.,s));vec3 cv=mix(vec3(1.,.56,.24),vec3(1.,.77,.48),tono);cv=mix(cv,vec3(.55,.72,1.),step(.93,tono));
 float cort=mix(.55,1.,smoothstep(.0,.12,abs(f.x-.5)))*mix(.7,1.1,f.y);
 // de lejos, grupos de ventanas del tamaño de un píxel: siguen siendo irregulares y no parpadean
 float gk=exp2(max(0.,ceil(log2(max(max(aa.x,aa.y)*1.3,1e-3)))));vec2 gg=floor(g/gk);float hl=h2(gg+vec2(s*.37,s*.11));
 float lej=step(hl,uVentanas*viva*.8)*hay*(1.-bajo*step(gk,1.5))*mix(.5,1.25,fract(hl*57.));vec3 cl=mix(vec3(1.,.58,.26),vec3(1.,.8,.55),fract(hl*91.));
 r+=mix(cv*vent*enc*cort*mix(.35,1.5,tono)*1.05,cl*lej*.62,lejos)*uNoche;
 float tienda=step(h2(vec2(cc*.37,s)),uComercio*(tipo==2.?.9:.42))*bajo;r+=mix(vec3(1.,.72,.42),vec3(1.,.9,.78),c)*vent*tienda*uNoche*1.2;
 if(tipo==3.||tipo==4.)r+=col*vec3(1.,.66,.34)*uNoche*mix(1.1,.35,vU.y/H);
 o=vec4(niebla(r,vP,uOjo,uBruma),1);}`];

export const CUBIERTAS = [`layout(location=0)in vec4 aA;layout(location=2)in float aS;layout(location=3)in vec2 aT;uniform mat4 uVP;uniform vec2 uCelda;out vec3 vP;flat out vec3 vD;
void main(){vec3 p=vec3(uCelda+aA.xy*.05,aA.w*.1);vP=p;vD=vec3(aS,aT.x,aT.y);gl_Position=uVP*vec4(p,1);}`,
`${CIELO}${COMUN}in vec3 vP;flat in vec3 vD;out vec4 o;uniform float uHayC;uniform sampler2D uOrtoC;
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));if(n.z<0.)n=-n;float a=h1(vD.x+3.),b=h1(vD.x+29.);bool teja=mod(floor(vD.z/4.),2.)>.5;
 vec3 col;float d=length(vP-uOjo),cerca=smoothstep(900.,120.,d);
 if(teja){col=mix(vec3(.42,.17,.085),vec3(.55,.29,.16),a);col=mix(col,vec3(.33,.20,.14),step(.8,b));
  vec2 e=n.z>.985?vec2(1,0):normalize(n.xy);float u=dot(vP.xy,vec2(-e.y,e.x)),w=dot(vP.xy,e);col*=1.+cerca*(.16*sin(u*16.)+.1*sin(w*9.));}
 else{col=mix(vec3(.36,.31,.26),vec3(.50,.45,.38),a);col=mix(col,vec3(.40,.19,.11),step(.62,b));col=mix(col,vec3(.25,.26,.27),step(.9,b));
  vec2 q=fract(vP.xy/mix(9.,14.,a));float caja=step(q.x,.16)*step(q.y,.22)*step(.5,b);col*=1.-caja*.3*cerca;}
 col*=.78+.44*ruido(vP.xy*.35)*.8+.12*ruido(vP.xy*1.9);
 // el color de cada tejado sale de la ortofoto; la textura de tejas y salidas, de lo anterior
 vec2 dq=(vP.xy-uDominio.xy)/uDominio.zw;if(uHayC>.5&&all(greaterThan(dq,vec2(0)))&&all(lessThan(dq,vec2(1)))){float g=dot(col,vec3(.3,.6,.1));col=mix(col,texture(uOrtoC,dq).rgb*1.12*clamp(g/.27,.72,1.3),.8);}
 vec3 r=iluminar(col,n,vP,1.);float luz=capas(vP.xy).r;r+=col*FAROLA*luz*uNoche*.12+col*vec3(.09,.075,.09)*uNoche*.5;
 o=vec4(niebla(r,vP,uOjo,uBruma),1);}`];

export const PROFUNDIDAD_MUROS = [MUROS[0].replace('out vec3 vP;out vec3 vN;out vec2 vU;flat out vec4 vD;', 'vec3 vP,vN;vec2 vU;vec4 vD;'), 'void main(){}'];
export const PROFUNDIDAD_CUBIERTAS = [CUBIERTAS[0].replace('out vec3 vP;flat out vec3 vD;', 'vec3 vP,vD;'), 'void main(){}'];

export const TERRENO = [`layout(location=0)in vec3 aP;uniform mat4 uVP;out vec3 vP;void main(){vP=aP;gl_Position=uVP*vec4(aP,1);}`,
`${CIELO}${COMUN}in vec3 vP;out vec4 o;uniform sampler2D uOrto,uOrtoC;uniform float uLado,uHayC,uLejos;
void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));if(n.z<0.)n=-n;if(uLejos<.5)n=normalize(mix(n,vec3(0,0,1),.4));
 vec2 q=vP.xy/(2.*uLado)+.5;vec3 col=vec3(.17,.16,.11);float dentro=smoothstep(.5,.46,max(abs(q.x-.5),abs(q.y-.5)));
 if(dentro>0.)col=mix(col,texture(uOrto,q).rgb*1.05,dentro);float alto=smoothstep(900.,1500.,vP.z);col=mix(col,vec3(.55,.58,.62),alto*.55);
 vec3 c=capas(vP.xy);vec2 d=(vP.xy-uDominio.xy)/uDominio.zw;bool en=all(greaterThan(d,vec2(0)))&&all(lessThan(d,vec2(1)));
 if(en&&uHayC>.5)col=texture(uOrtoC,d).rgb;
 if(en&&uHayC<.5){float gr=ruido(vP.xy*.6)*.5+ruido(vP.xy*.11)*.5;col=mix(col,vec3(.27,.245,.21),.45);col=mix(col,mix(vec3(.10,.125,.045),vec3(.17,.17,.075),gr),c.g*.8);col*=.85+.3*gr;}
 col=mix(col,vec3(.035,.055,.06),c.b);
 vec3 r=iluminar(col,n,vP,.92);vec3 v=normalize(vP-uOjo);if(c.b>.02){vec3 f=reflect(v,normalize(vec3(ruido(vP.xy*.5)-.5,ruido(vP.xy*.5+9.)-.5,18.)));r=mix(r,cielo(vec3(f.xy,abs(f.z)))*.75,c.b*(.1+.75*pow(1.-max(-v.z,0.),3.)));}
 r+=col*FAROLA*c.r*uNoche*1.5+FAROLA*c.r*c.r*uNoche*.045;
 if(!en){float L=dot(texture(uOrto,q,3.).rgb,vec3(1));float dd=length(vP.xy);float ur=smoothstep(17000.,6000.,dd)*smoothstep(.2,.4,L);r+=FAROLA*uNoche*ur*.022*(.4+1.2*ruido(vP.xy/160.));}
 o=vec4(niebla(r,vP,uOjo,uBruma*mix(1.,.62,uLejos)),1);}`];

export const CALLES = [`layout(location=0)in vec4 aA;layout(location=1)in vec4 aB;uniform mat4 uVP;uniform vec2 uCelda;out vec3 vP;out vec2 vU;flat out vec2 vD;
void main(){float t=float(gl_VertexID&1),k=float(gl_VertexID>>1)*2.-1.;float w=floor(mod(aA.w+65536.,256.)),fl=floor(mod(aA.w+65536.,65536.)/256.);
 if(mod(fl,2.)>.5){gl_Position=vec4(2,2,2,1);return;}vec2 a=aA.xy*.05,b=aB.xy*.05,d=b-a;float l=max(length(d),.01);d/=l;float an=w*.05;
 vec2 p=uCelda+mix(a-d*an*.4,b+d*an*.4,t)+vec2(-d.y,d.x)*k*an;vP=vec3(p,mix(aA.z,aB.z,t)*.1+.35);vU=vec2(t*l,k*an);vD=vec2(an,floor(fl/2.));gl_Position=uVP*vec4(vP,1);}`,
`${CIELO}${COMUN}in vec3 vP;in vec2 vU;flat in vec2 vD;out vec4 o;
void main(){vec3 col=mix(vec3(.115,.112,.11),vec3(.20,.175,.15),step(vD.y,.5));col*=.85+.3*ruido(vP.xy*.8);float e=abs(vU.y),aa=fwidth(vU.y);
 float acera=smoothstep(vD.x-1.5-aa,vD.x-1.5+aa,e)*step(3.,vD.x);col=mix(col,vec3(.27,.25,.22),acera);
 if(vD.y>1.5){float r=smoothstep(.12+aa,.12,e)*step(.45,fract(vU.x/7.));col=mix(col,vec3(.5),r*smoothstep(1.2,.3,aa));}
 vec3 r=iluminar(col,vec3(0,0,1),vP,.9);float c=capas(vP.xy).r;r+=col*FAROLA*uNoche*c*3.6+FAROLA*uNoche*c*.05*step(1.5,vD.y);
 o=vec4(niebla(r,vP,uOjo,uBruma),1);}`];

export const ARBOLES = [`layout(location=0)in vec3 aP;layout(location=1)in vec3 aI;layout(location=2)in vec2 aH;uniform mat4 uVP;uniform vec2 uCelda;out vec3 vP;out vec3 vN;flat out float vS;
void main(){float h=aH.x*.1,s=aH.y;float g=s*.7;mat2 R=mat2(cos(g),sin(g),-sin(g),cos(g));vec3 q=aP;q.xy=R*q.xy;float r=h*mix(.30,.44,fract(s*.37));
 vec3 p=vec3(uCelda+aI.xy*.05,aI.z*.1)+vec3(q.xy*r,aP.z<-.95?0.:h*.62+q.z*h*.40);vP=p;vN=normalize(vec3(q.xy,q.z*.8+.15));vS=s;gl_Position=uVP*vec4(p,1);}`,
`${CIELO}${COMUN}in vec3 vP;in vec3 vN;flat in float vS;out vec4 o;void main(){vec3 n=normalize(vN);float a=fract(vS*.619);
 vec3 col=mix(vec3(.055,.085,.028),vec3(.14,.13,.05),a);col=mix(col,vec3(.20,.12,.05),step(.86,a));col*=.7+.7*ruido(vP.xy*2.3+vP.z);
 vec3 r=iluminar(col,n,vP,mix(.45,1.,n.z*.5+.5));r+=col*uSolLuz*.16*pow(max(dot(normalize(vP-uOjo),uSol),0.),3.);r+=col*FAROLA*capas(vP.xy).r*uNoche*mix(1.7,.5,n.z*.5+.5);
 o=vec4(niebla(r,vP,uOjo,uBruma),1);}`];

export const PERIFERIA = [`layout(location=0)in vec3 aP;layout(location=1)in vec4 aI;layout(location=2)in vec4 aL;uniform mat4 uVP;out vec3 vP;out vec3 vN;flat out float vS;out float vH;
void main(){float a=aI.w*1e-4;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));vec2 m=R*(aP.xy*aL.xy*.05);vec3 p=vec3(aI.xy+m,aI.z*.1+(aP.z>0.?aL.z*.1:-4.));
 vP=p;vec3 n=aP.z>1.5?vec3(0,0,1):vec3(0);vN=n;vS=aL.w;vH=aP.z>0.?aL.z*.1:0.;gl_Position=uVP*vec4(p,1);}`,
`${CIELO}${COMUN}in vec3 vP;in vec3 vN;flat in float vS;in float vH;out vec4 o;uniform float uVentanas,uLado;uniform sampler2D uOrto;void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));if(dot(n,uOjo-vP)<0.)n=-n;
 float a=h1(vS),b=h1(vS+9.);bool te=n.z>.7;vec3 col=te?mix(vec3(.38,.2,.13),vec3(.42,.38,.33),step(.45,b)):mix(vec3(.56,.40,.27),vec3(.64,.58,.49),a);col=te?mix(col,texture(uOrto,vP.xy/(2.*uLado)+.5).rgb*1.15,.65):mix(col,vec3(.36,.17,.11),step(.62,b));
 vec3 r=iluminar(col,n,vP,.85);if(!te){float w=step(h2(floor(vec2(dot(vP.xy,vec2(-n.y,n.x))/3.4,vH/3.1))+vS),uVentanas*.5);r+=vec3(1.,.62,.32)*uNoche*w*.38;}
 r+=col*FAROLA*uNoche*.14*exp(-vH/8.);o=vec4(niebla(r,vP,uOjo,uBruma),1);}`];

export const LEJANAS = [`layout(location=0)in vec3 aP;layout(location=1)in float aS;uniform mat4 uVP;uniform float uNoche,uEsc;uniform vec3 uOjo;out float vK;flat out float vS;
void main(){vec3 p=vec3(aP.xy,aP.z*.1+7.);p.xy+=vec2(fract(aS*.013)-.5,fract(aS*.037)-.5)*26.;gl_Position=uVP*vec4(p,1);float d=distance(p,uOjo);vS=aS;vK=uNoche*exp(-d/7500.)*mix(.35,1.,fract(aS*.071))*.8;gl_PointSize=clamp(uEsc*4./d,1.5,6.);}`,
`in float vK;flat in float vS;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;o=vec4(mix(vec3(1.,.55,.21),vec3(1.,.86,.68),step(.75,fract(vS*.0137)))*exp(-r*3.)*vK*1.6,0);}`];

export const FAROLAS = [`layout(location=0)in vec4 aP;uniform mat4 uVP;uniform float uNoche,uEsc;uniform vec3 uOjo;out float vK;flat out float vS;
void main(){vec3 p=vec3(aP.xy*.2,aP.z*.1+6.5);gl_Position=uVP*vec4(p,1);float d=distance(p,uOjo);vS=aP.w;float t=uEsc*4.2/d;vK=uNoche*min(1.,t/1.6)*exp(-d/9000.);gl_PointSize=clamp(t,1.6,26.);}`,
`in float vK;flat in float vS;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float n=exp(-r*7.)*2.6+exp(-r*2.)*.16;vec3 c=fract(vS*.0137)>.8?vec3(1.,.83,.62):vec3(1.,.56,.21);o=vec4(c*n*vK*1.25,0);}`];

export const FONDO = ['out vec2 v;void main(){v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,.999999,1.);}',
`${CIELO}in vec2 v;out vec4 o;uniform mat4 uInv;uniform vec3 uOjo;float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ru(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){vec4 a=uInv*vec4(v,1,1);vec3 d=normalize(a.xyz/a.w-uOjo);vec3 c=cielo(d);float bajo=1.-smoothstep(.05,.5,uSolReal.z);
 if(d.z>0.){vec2 q=d.xy/(d.z+.11);float n=ru(q*vec2(1.3,2.6))*.5+ru(q*vec2(3.1,6.)+7.)*.3+ru(q*vec2(8.,15.))*.2;float nu=smoothstep(.5,.86,n)*smoothstep(.015,.14,d.z)*smoothstep(.9,.25,d.z);
  float s=pow(max(dot(normalize(d.xy),normalize(uSolReal.xy)),0.),2.);c=mix(c,mix(uOpuesto,uJunto*1.25,s)*mix(1.,.9,bajo),nu*.42*(1.-uNoche*.82));
  vec2 e=vec2(atan(d.x,d.y)*190.,d.z*260.);vec2 k=floor(e);float r=h2(k);if(r>.986){vec2 f=fract(e)-.5;c+=vec3(.8,.88,1.)*smoothstep(.16,.0,length(f))*uNoche*uNoche*(r-.986)*50.*smoothstep(.05,.35,d.z);}}
 float m=dot(d,uSolReal);c+=uJunto*smoothstep(.99985,.99994,m)*9.*step(-.02,uSolReal.z);o=vec4(c,1);}`];
