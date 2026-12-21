const loadThree=()=>import('./vendor/three.module.min.js');
const coatSrc='./coat.png',roomSrc='./sun.png';
async function loadCatSound(){
  const res=await fetch('./mikan-sounds.mp3?v=25');
  if(!res.ok)throw Error('声音载入失败 '+res.status);
  return res.arrayBuffer();
}
async function loadModel(){
  const res=await fetch('./mikan.glb');
  if(!res.ok)throw Error('模型加载失败 '+res.status);
  if(!res.body)return new Uint8Array(await res.arrayBuffer());
  const reader=res.body.getReader(),bytes=new Uint8Array(11299732);
  const bar=document.getElementById('loaded');let used=0;
  for(;;){
    const {value,done}=await reader.read();if(done)break;
    bytes.set(value,used);used+=value.length;
    if(bar)bar.value=used/bytes.length;
  }
  if(used!==bytes.length)throw Error('未能完整下载模型');
  return bytes;
}
// All body measurements stay constant. Only the articulated pose changes.
const vert=`
uniform float clockT,blink,relax,touched,swish,tingle,sniff,lidOffset,velvet;
uniform vec2 earTurn,toes;
uniform vec3 contact,nudge,scrub;
uniform float contentment,tailFreedom,gape,respiration;
#ifdef WHISKER
  uniform float framePixels;
  attribute vec3 wire,ribbon;
  varying vec3 fibre;
#endif
#if !defined(EYES) && !defined(WHISKER)
attribute float mandible;
uniform highp sampler2D coatField;
uniform bool coatActive;
uniform vec3 coatMin,coatMax;
#ifdef HAIRS
  attribute vec3 anchors;
  attribute vec2 bary;
#else
  attribute vec3 grain;
  varying vec3 layAxis;
#endif
varying vec2 brushed;
// Each triangle anchors its fur in the same rest-space displacement field
// as the skin. Barycentric interpolation also keeps UV seams out of the trail.
void fetchCoat(int id,float w,inout vec4 hair,inout vec4 skin){
    ivec2 uv=ivec2(2*(id&255),id>>8);
    hair+=w*texelFetch(coatField,uv,0);
    skin+=w*texelFetch(coatField,uv+ivec2(1,0),0);
}
#endif
uniform mat4 rig[31];
attribute vec4 bones4,mix4;
varying float height;
#if !defined(WHISKER) && !defined(EYES)
attribute float cavity;
uniform highp usampler2D coatPoses;
uniform vec4 fitMix;
varying vec2 furContact;
void readFit(int id, int slot, float weight, inout vec3 slip, inout vec3 correction, inout vec2 cover){
    ivec2 xy=ivec2(4*(id&255)+slot,id>>8);
    uvec4 info=texelFetch(coatPoses,xy,0);
    slip+=(vec3(info.xyz&1023u)-512.)*(weight*.4/511.);
    correction+=(vec3(info.xyz>>10u)-32.)*(weight/25.);
    cover+=vec2(float(info.w&255u),float(info.w>>8u))*(weight/255.);
}
varying float ao;
#endif
uniform mat3 pose;
varying vec3 N,V,P;
varying vec2 UV;
varying float comb;
#ifdef HAIRS
uniform float framePixels;
attribute vec3 lean,rootPoint;
attribute float hairRadius,seedTone;
varying float cover;
varying float t,hairTone;
varying vec3 strand;
#endif
float sqM(vec2 a){return dot(a,a);}
void main(){
    #ifdef HAIRS
      vec3 p=rootPoint;
      float tip=position.y;
    #else
      vec3 p=position;
    #endif
    P=p;UV=uv;
    #ifdef WHISKER
      vec3 n=vec3(0.,0.,1.);
    #else
      vec3 n=normal;
    #endif
    #if !defined(WHISKER) && !defined(EYES)
      ao=cavity;
    #endif
    comb=0.;
    #if !defined(EYES) && !defined(WHISKER)
    if(P.z>.91&&P.y<.336){
      float dx=P.x-(P.x<0.?-.33:.33);
      float front=P.z-(P.x<0.?1.719:1.529);
      float w=(P.x<0.?toes.x:toes.y)*smoothstep(-.063,.177,front)*(1.-smoothstep(.14,.335,P.y));
      p.x+=w*(.216*dx+.007*sin(27.65*dx));
      p.y-=.156*w*P.y;
      p.z+=w*(.034-.41*dx*dx);
    }
    vec4 hair=vec4(0.),dent=vec4(0.);
    vec3 drag=vec3(0.);
    brushed=vec2(0.);
    if(coatActive&&all(greaterThanEqual(P,coatMin))&&all(lessThanEqual(P,coatMax))){
      #ifdef HAIRS
        fetchCoat(int(anchors.x),bary.x,hair,dent);
        fetchCoat(int(anchors.y),bary.y,hair,dent);
        fetchCoat(int(anchors.z),1.-bary.x-bary.y,hair,dent);
        vec3 grain=normalize(lean-normal*dot(normal,lean)+vec3(.0000001));
      #else
        fetchCoat(gl_VertexID,1.,hair,dent);
      #endif
      drag=(hair.xyz*255.-128.)/127.;
      dent=(dent*255.-128.)/127.;
      p+=-.062*dent.w*normal+.024*max(0.,dent.w)*drag;
      n=normalize(normal+dent.xyz);
      comb=hair.w;
      float alignment=dot(drag,grain);
      brushed=vec2(max(0.,alignment),max(0.,-alignment));
    }
    #endif
    #if !defined(HAIRS) && !defined(EYES) && !defined(WHISKER)
      layAxis=grain*(1.-.48*length(drag))+drag*.67;
    #endif
    float tail=tailFreedom*smoothstep(1.98,2.83,-p.z)*smoothstep(3.18,3.96,-p.z);
    p.x+=tail*.19*(.78*sin(clockT*1.24)+swish);
    p.y+=tail*.092*(.67*sin(clockT*1.45+.35)+swish);
    float neck=smoothstep(2.48,3.46,p.y)*smoothstep(.85,1.99,p.z);
    const vec3 pivot=vec3(0,3.40,2.02);
    #if !defined(EYES) && !defined(WHISKER)
    float oral=smoothstep(2.55,2.74,p.z)*(1.-smoothstep(.30,.44,abs(p.x)))*smoothstep(2.94,3.179,p.y);
    neck=mix(neck,1.,oral);
    float a=gape*mandible;
    mat2 hinge=mat2(cos(a),sin(a),-sin(a),cos(a));
    const vec2 jawCenter=vec2(3.226,2.536);
    p.yz=jawCenter+hinge*(p.yz-jawCenter);
    p.y-=.017*a*exp(-p.x*p.x/.003025);
    n.yz=hinge*n.yz;
    #endif
    if(neck>.0){
      float side=sign(p.x);
      float ear=smoothstep(3.92,4.49,p.y)*smoothstep(.19,.41,abs(p.x));
      float flick=pow(max(0.,sin(clockT*1.4+side*7.)),78.)*.032+tingle*step(0.,side*contact.x)*.119;
      float listen=side<0.?earTurn.x:earTurn.y;
      p.x+=side*ear*(.052*relax+flick+.063*gape+.29*listen);
      p.y-=ear*(.033*relax+flick*.45+.051*gape+.195*listen);
      p.z+=ear*(.017*sin(clockT*2.+side)-.85*flick-.38*listen);
      vec2 eye=vec2(abs(p.x)-.272,p.y-3.702);
      // The oral cavity is joined to the lip cut at y <= 3.267. Keep that
      // edge welded while the pads rise, including on the first lick frame.
      float aboveLip=smoothstep(3.268,3.329,p.y);
      float muzzle=aboveLip*exp(-sqM(vec2((p.y-3.4)*6.,(p.z-2.98)*4.)));
      muzzle*=1.-smoothstep(.0,.1,gape);
      p.y+=muzzle*(.018*sniff+.019*relax);
      p.z+=muzzle*.018*sniff;
      // The paired whisker pads lift as the cheeks tighten. Fade before
      // the jaw cut, and move the roots and the soft coat together.
      vec2 padXY=vec2((abs(p.x)-.146)*8.6,(p.y-3.354)*11.2);
      float pad=aboveLip*exp(-dot(padXY,padXY))*smoothstep(2.67,2.88,p.z);
      float plump=aboveLip*exp(-sqM(padXY*.76))*smoothstep(2.65,2.87,p.z)*(1.-smoothstep(.02,.33,gape));
      float raise=(pad*(.018+.016*relax+.009*sniff)+.014*plump)*(1.-smoothstep(.02,.33,gape));
      p.x+=side*plump*.014;
      p.y+=.0065*plump*relax;
      p.z+=raise;p.y+=raise*.42;
      n=normalize(n+vec3(vec2(side*15.,16.)*padXY*raise,0.));
      p.x+=side*.011*muzzle*relax;
      p.z-=.014*clamp(blink+lidOffset*side,0.,1.)*exp(-dot(eye,eye)*60.)*smoothstep(2.43,2.65,p.z);
      #if !defined(EYES) && !defined(WHISKER)
      // Let the skin ride over the corneal cap when the lids meet. Both
      // upper and lower edges stay pinned at the two corners of each eye.
      if(p.z>2.48&&abs(eye.x)<.154&&abs(eye.y)<.122){
        vec2 uvEye=vec2(eye.x,eye.y-.15*eye.x-.006*side)/vec2(.125,.084);
        float cap=max(0.,1.-dot(uvEye,uvEye));
        float lift=clamp(blink+lidOffset*side,0.,1.)*(.032+.006*relax);
        p.z+=lift*cap*cap;
        n=normalize(n+vec3(lift*4.*cap*uvEye/vec2(.125,.084),0.));
      }
      #endif
      #ifdef WHISKER
        float sweep=smoothstep(.27,1.05,abs(p.x))*(1.-smoothstep(3.6,4.,p.y));
        p.y+=sweep*(.025*sin(2.4*clockT+side)+.056*sniff+.06*relax+.072*gape);
        p.z+=sweep*(.137*sniff+.048*relax);
        float twitch=sweep*sin(ribbon.z*1.84+clockT*5.3+7.*side);
        p.z+=twitch*(.006+.018*sniff);
        p.y+=twitch*(.004+.009*tingle);
        float pressure=step(.001,side*contact.x)*scrub.z*sweep;
        p.y+=pressure*(.087*scrub.y+.035*relax);
        p.x+=pressure*.039*scrub.x;
        p.z-=pressure*(.083+.044*abs(scrub.x));
      #endif
      p=mix(p,pose*(p-pivot)+pivot+nudge,neck);
      n=normalize(mix(n,pose*n,neck));
    }
    float rib=smoothstep(1.53,2.46,p.y)*exp(-pow(abs(p.z-.75),2.));
    #ifndef WHISKER
    float breath=2.*respiration-1.;
    p+=n*rib*(.013+.007*contentment)*breath;
    #endif
    #ifdef WHISKER
      // Shift each whisker as a strand, never by its radial tube normals.
      p.z-=.011*exp(-dot(P-contact,P-contact)*14.)*touched;
    #endif
    mat4 skin=rig[int(bones4.x)]*mix4.x+rig[int(bones4.y)]*mix4.y
             +rig[int(bones4.z)]*mix4.z+rig[int(bones4.w)]*mix4.w;
    #ifdef HAIRS
      // Lay guard hairs down along their normal grain. Against it, raise
      // individual tufts behind the finger and let the natural lay return.
      vec3 curl=lean;
      float force=clamp(length(drag),0.,1.);
      if(comb+force>.002){
        vec3 bend=drag-normal*dot(normal,drag);
        float L=length(lean);
        float height0=dot(lean,normal)/max(.00001,L);
        float scatter=.5+.5*sin(59.*P.x+77.*P.y+26.*P.z+seedTone*13.);
        float ruffle=brushed.y*(1.-clamp(dent.w*1.34,0.,1.));
        vec3 axis=lean/max(L,.00001)-height0*normal;
        vec3 swept=axis*(1.-.52*force)+bend*(.84+.21*scatter);
        float lift=height0*(1.-.74*comb)+(.97+.53*scatter)*ruffle;
        // Vary recovery across outer and shorter hairs. In a reverse
        // pass the individual tips turn outwards from the pressed line.
        vec3 flick=cross(normal,axis)*ruffle*(scatter-.5)*.81;
        curl=normalize(swept+flick+normal*max(.028,lift))*L*(1.-.18*comb);
      }
      curl.yz=hinge*curl.yz;
      vec3 worldLean=mix(curl,pose*curl,neck);
      float shaft=length(worldLean);
      float rise=clamp(dot(worldLean,n)/max(shaft,.00001),.035,.96);
      t=tip;hairTone=seedTone;
    #endif
    #if !defined(EYES) && !defined(WHISKER)
      skin=skin*(1.-oral)+rig[5]*oral;
    #endif
    p=(skin*vec4(p,1.)).xyz;
    n=normalize(mat3(skin)*n);
    #if !defined(WHISKER) && !defined(EYES)
      vec3 slip=vec3(0.),correction=vec3(0.);
      furContact=vec2(0.);
      for(int j=0;j<4;j++){
        float w=fitMix[j];
        if(w>.00001){
          #ifdef HAIRS
            readFit(int(anchors.x),j,bary.x*w,slip,correction,furContact);
            readFit(int(anchors.y),j,bary.y*w,slip,correction,furContact);
            readFit(int(anchors.z),j,(1.-bary.x-bary.y)*w,slip,correction,furContact);
          #else
            readFit(gl_VertexID,j,w,slip,correction,furContact);
          #endif
        }
      }
      p+=slip;
      n=normalize(n+correction);
      // Ambient contact at the chin and knees evolves with the pose.
      ao=max(ao,.55*furContact.x)+.039*fitMix.z*(1.-smoothstep(.0,.35,p.y));
    #endif
    #ifdef HAIRS
      // Skin the root only. Reproject the shaft on the corrected tangent
      // plane so it keeps its physical length through a deep fold.
      vec3 along=mat3(skin)*worldLean;
      along=normalize(along-n*dot(n,along)+vec3(1.e-7));
      vec3 strandAxis=along*sqrt(max(.0,1.-rise*rise))+n*rise;
      float bend=.49*(1.-comb)*(.66+.34*rise);
      vec3 bowed=strandAxis*tip+n*(bend*tip*(1.-tip));
      p+=shaft*bowed-.0011*n*(1.-tip);
      strand=normalMatrix*(strandAxis+n*bend*(1.-2.*tip));
    #endif
    height=p.y;
    p.y=max(-.058,p.y);
    vec4 pos=modelViewMatrix*vec4(p,1.);
    N=normalize(normalMatrix*n);V=-pos.xyz;
    #ifdef WHISKER
      // Expand by a fraction of a pixel on either side, then integrate the
      // coverage in the fragment. This keeps the tapered tips from stippling.
      vec3 tangent=normalMatrix*mat3(skin)*mix(wire,pose*wire,neck);
      vec2 across=normalize(vec2(-tangent.y,tangent.x)+vec2(1e-7,0.));
      float perPixel=2./(projectionMatrix[1][1]*framePixels);
      float radius=ribbon.y/perPixel;
      float edge=(radius+.72)*ribbon.x;
      pos.xy+=across*edge*perPixel;
      fibre=vec3(edge,radius,ribbon.z);
    #endif
    #ifdef HAIRS
      float pitch=2./(projectionMatrix[1][1]*framePixels);
      vec2 edge=normalize(vec2(-strand.y,strand.x)+vec2(1.e-7));
      float real=hairRadius*(1.+.25*furContact.y);
      float radius=max(real,pitch*.51);
      pos.xy+=edge*position.x*radius;
      cover=clamp(real/radius,.24,1.);
    #endif
    gl_Position=projectionMatrix*pos;
}`;
const frag=`
uniform sampler2D atlas,coat,windowMap,follicles;
#ifdef WHISKER
varying vec3 fibre;
#endif
varying float height;
uniform float blink,relax,pupil,day,gape,lidOffset,velvet;
uniform vec3 sky;
vec3 daylightTint(vec3 color,vec3 normal){
    float lamp=smoothstep(-.42,.87,dot(normal,vec3(.77,.48,.31)));
    vec3 amber=color*vec3(1.034,.849,.741)+vec3(.018,.008,.012);
    vec3 evening=color*mix(vec3(.477,.553,.803),vec3(.973,.768,.655),lamp);
    evening+=vec3(.074,.109,.182)*max(0.,-normal.x);
    return mix(mix(color,amber,sky.x),evening,sky.y)*(1.-vec3(.104,.09,.066)*sky.z);
}
uniform vec2 look,reflection;
varying vec3 N,V,P;
varying vec2 UV;
varying float comb;
#if !defined(WHISKER) && !defined(EYES)
varying vec2 brushed;
varying vec2 furContact;
varying float ao;
#ifndef HAIRS
varying vec3 layAxis;
uniform highp sampler3D downNoise;
// Integrate noise along the local growth direction. This volume is fixed
// to the bind surface, independent of UV islands, camera direction or time.
float napSample(vec3 p,vec3 axis){
  vec3 uv=p*(137./96.);
  vec3 stepDir=normalize(axis+vec3(.00001))*(.92/96.);
  float sum=0.;
  for(int i=-4;i<=4;i++)sum+=texture(downNoise,uv+float(i)*stepDir).r;
  vec3 clump=p*(53./96.);
  float soft=texture(downNoise,clump-stepDir).r+texture(downNoise,clump).r+texture(downNoise,clump+stepDir).r;
  return (sum-4.5)*.074+(soft-1.5)*.039;
}
#endif
#endif
#ifdef HAIRS
varying float t,hairTone,cover;
varying vec3 strand;
#endif
float sq(float x){return x*x;}
float orb(vec2 x){return dot(x,x);}
float noise(vec2 x){return fract(sin(dot(x,vec2(41.31,211.24)))*28592.5);}
// Locally coherent, surface-locked grain. No random phase between frames.
float hash21(vec2 c){
    vec3 v=fract(c.xyx*vec3(.1031,.103,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
}
float fuzz(vec2 p){
    vec2 a=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash21(a),hash21(a+vec2(1,0)),f.x),
               mix(hash21(a+vec2(0,1)),hash21(a+vec2(1,1)),f.x),f.y);
}
const vec2 resolution=vec2(1536.,1024.);
vec3 readArt(vec2 px){return texture2D(atlas,px/resolution).rgb;}
// Dense directional fibres underneath the triangular guard hairs. Both
// charts are in the cat's rest space, so their detail cannot slide on a turn.
float undercoat(float x,float y,float z){
    float across=.74*abs(x)+.52*(296.-100.*z);
    float u=x*(1.-.0044*max(0.,96.-y))+.26*sin(y*.37+x*.24)+.21*sin(y*.15-x*.33);
    float v=(y-122.)*(1.-.0071*across)+.084*across+.58*sin(.18*across+y*.09);
    float crown=1.-smoothstep(83.,111.,y);
    float center=1.-smoothstep(7.,20.,abs(x));
    float flutter=fuzz(vec2(x,y)*.37)-.5;
    float vertical=smoothstep(.34,.69,max(center,crown)+.31*flutter);
    vec2 cheek=vec2(across*.412+v*.083,v*3.095)+sign(x)*37.;
    vec2 brow=vec2(y*.491,u*3.32);
    float bias=fuzz(vec2(x,y)*1.14)-.5;
    cheek.y+=bias*.56;
    brow.y+=bias*.53;
    float filterA=1.-smoothstep(.71,1.68,fwidth(cheek.y));
    float filterB=1.-smoothstep(.71,1.68,fwidth(brow.y));
    float warm=(fuzz(cheek)-.5)*filterA;
    float cool=(fuzz(brow)-.5)*filterB;
    float fuzziness=mix(filterA,filterB,vertical);
    // Broken tips on the cheek and forehead give the diffuse underfur depth.
    float part=mix(cheek.y,brow.y,vertical);
    float fine=(fuzz(vec2(mix(across,y,vertical)*.75,part*1.71))-.5)
             *(1.-smoothstep(.59,1.56,fwidth(part)*1.71));
    return .132*mix(warm,cool,vertical)+.059*bias*fuzziness+.084*fine;
}
// Staggered, irregular dimples on the nose leather. Only the small bare
// triangle evaluates this routine. Filter highlights out at a distance.
vec3 noseLeather(vec3 base,vec3 n,vec3 v,vec3 sun,vec2 uv){
    vec2 p=uv*1.41+11.94;
    vec2 cell=floor(p),f=fract(p),delta=vec2(0.);
    float nearest=10.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
       vec2 q=vec2(float(i),float(j));
       vec2 jitter=vec2(hash21(cell+q),hash21(cell+q+13.13));
       vec2 local=f-q-(.17+.66*jitter);
       float dist=dot(local,local);
       if(dist<nearest){nearest=dist;delta=local;}
    }
    float fade=1.-smoothstep(.4,1.18,length(fwidth(p)));
    float speck=fuzz(uv*3.1)-.5;
    float field=exp(-4.4*nearest);
    vec3 m=normalize(n+vec3(delta.x,-delta.y,0.)*field*fade*.72);
    vec3 halfVector=normalize(v+sun);
    vec3 pane=normalize(v+vec3(-.36,.74,.64));
    float broad=pow(max(dot(n,halfVector),.0),19.);
    float moist=pow(max(dot(m,halfVector),.0),95.);
    float sheen=pow(max(dot(m,pane),.0),143.);
    float naris=exp(-sq((abs(uv.x)-6.65)/2.11)-sq((uv.y-120.55+.57*(abs(uv.x)-6.65))/1.44));
    vec3 result=base*vec3(1.008,.992,1.015);
    result+=fade*((field-.42)*.061+speck*.055);
    result+=vec3(1.,.849,.794)*(.095*broad+.178*moist+.091*sheen);
    return mix(result,vec3(.241,.056,.041),naris*.65);
}
// The geometry and this mapping share the same lid silhouette (eyes.py).
// Move the skin over the tear film when blinking. Preserve the fur at the canthi.
vec3 eyelids(vec2 px,vec3 skin,vec3 n){
    float side=px.x<255.?-1.:1.;
    vec2 offset=px-(side<0.?vec2(190.,710.):vec2(325.,707.));
    vec2 q=offset;q.y+=.151*side*q.x;
    if(abs(q.x)>43.||abs(q.y)>40.)return skin;
    float x=q.x/29.35;
    float arch=max(0.,1.-x*x);
    float top=-19.6*pow(arch,.63);
    float bot=18.8*pow(arch,.70);
    float mid=-(3.1+3.38*relax)*arch+2.35*side*x*arch;
    float lidBlink=clamp(blink+side*lidOffset,0.,1.);
    // Lift the lower lid at rest. Relax the inner corners of the upper
    // lid, without changing either the eye spacing or the tear ducts.
    float closed=clamp(.054+.946*lidBlink+(.059*velvet+.036*relax)*(1.-lidBlink),0.,1.);
    top+=velvet*arch*(.36+2.32*side*x);
    bot-=velvet*arch*(1.26+.75*side*x);
    float upper=mix(top,mid,closed),lower=mix(bot,mid,closed);
    float a=q.y-upper,b=lower-q.y;
    float edge=min(a,b);
    float fade=(1.-smoothstep(26.,39.,abs(q.y)))*(1.-smoothstep(25.,39.,abs(q.x)));
    // Transfer only the fur along the shut lid on the reference plate. Upper
    // and lower samples keep their spacing while the opening between them shrinks.
    float horizontal=-q.x*side*1.29;
    float crease=659.+.00172*sq(horizontal)+.07*max(0.,horizontal-23.);
    float vertical=a<b?min(a,0.):max(-b,0.);
    vec2 st=vec2(1247.3+horizontal,crease+vertical*1.05);
    vec3 lid=readArt(st);
    float along=1.-smoothstep(26.,38.,abs(q.x));
    float width=1.-smoothstep(19.,36.,abs(q.y));
    float w=max(along*width,fade);
    float moving=smoothstep(.013,.191,closed);
    skin=mix(skin,lid*(1.01+.043*noise(floor(st*vec2(2.1,.79)))),moving*w);
    float outline=1.-smoothstep(.84,1.105,abs(x));
    skin*=1.-outline*(.086*exp(-sq(edge/4.))+.065*exp(-sq((a+6.)/2.5))*closed);
    float line=1.-smoothstep(.11,1.61,abs(edge)-.33*arch);
    vec3 liner=mix(vec3(.23,.115,.06),vec3(.305,.153,.094),closed);
    // Fine hairs break up the crease. A narrow band of light sits under
    // the lower lid but dies at the outer corner.
    float hairs=fuzz(vec2(q.x*1.25,a*.28)+side*6.);
    float roll=exp(-sq((b+3.25+.45*hairs)/1.38))*(1.-closed);
    skin+=vec3(.071,.048,.031)*roll*outline;
    skin*=1.-.14*exp(-sq((a+2.5+hairs)/2.7))*outline*(1.-closed);
    skin=mix(skin,liner,(.634+.147*hairs-.36*closed)*line*outline);
    #ifndef EYES
      return skin;
    #else
      if(edge<.31||closed>=.99)discard;
      // The cornea and the iris are at different depths. Shift the
      // pigment with the gaze and refract it at the edge of the dome.
      vec2 sight=vec2(reflection.x,-reflection.y);
      vec2 p=offset+vec2(side*(2.01+.27*relax),1.21)-look*vec2(6.02,4.44)
             +sight*vec2(2.72,2.34)*arch;
      p*=1.+.057*orb(p/24.);
      float r=max(.001,length(p));
      vec2 ray=p/r;
      vec2 tangent=vec2(ray.y,-ray.x);
      // Pigment is sampled in a circular field, without a seam at +/- pi.
      // Adjacent radial threads form small fans and disappear under the frill.
      float variation=fuzz(ray*5.19+side*11.+r*.032);
      vec2 spoke=ray+tangent*((variation-.5)*.082+.017*sin(r*.46+ray.x*5.));
      float fibres=fuzz(spoke*26.2+side*3.1+r*.112);
      float thread=fuzz(spoke*53.1+side*8.3+r*.16);
      float crypt=fuzz(spoke*10.4-side*3.25+r*.34);
      float mottling=fuzz(p*1.38+side*3.17);
      float fadeFine=1.-smoothstep(.5,1.75,length(fwidth(p)));
      vec3 gold=mix(vec3(.345,.188,.083),vec3(.79,.586,.286),smoothstep(-18.,17.,p.y));
      gold+=vec3(.039,.027,.01)*exp(-sq((r-16.7)/3.12));
      gold*=.97+.172*(variation-.5)+.156*(fibres-.5)+.141*(crypt-.5)
                 +fadeFine*(.132*(thread-.5)+.108*(mottling-.5));
      gold+=vec3(.008,.036,.043)*(1.-smoothstep(-7.,11.,p.y))*(.61+crypt);
      float dilation=smoothstep(6.,13.,pupil);
      vec2 aperture=p/vec2(pupil,14.9+1.89*dilation);
      // A vertical feline slit rounds out continuously as the pupil widens.
      float core=length(aperture)+(.287-.257*dilation)*(sqrt(sq(aperture.x)+.027)-.164)*sq(aperture.y);
      float frill=core-1.27+.127*(fibres-.5)+.18*(variation-.5)+.071*(thread-.5);
      gold*=1.-.23*exp(-sq((frill+.09)*10.))-.14*smoothstep(.67,.93,crypt);
      gold+=vec3(.105,.071,.023)*exp(-sq(frill*11.));
      // Uneven pigment at the collarette and the outer limbal ring.
      float lobe=fuzz(spoke*17.1+3.45*variation-side*5.7);
      float silk=exp(-sq((core-1.38-.27*(lobe-.5))/.31));
      gold+=vec3(.097,.084,.034)*silk*fadeFine*(.32+thread);
      gold*=1.+.147*(lobe-.5)*smoothstep(-3.,16.,p.y);
      gold+=vec3(.045,.031,.003)*smoothstep(5.,16.,p.y)*(1.-closed);
      float edgeR=r+.97*(variation-.5)+.54*(thread-.5);
      vec3 iris=mix(gold,vec3(.171,.082,.044),smoothstep(19.4,26.08,edgeR));
      iris=mix(iris,vec3(.354,.175,.136),smoothstep(25.4,31.,r));
      iris=mix(iris,vec3(.221,.101,.041),1.-smoothstep(.957,1.15,core));
      float soft=clamp(.56*fwidth(core),.041,.16);
      vec3 abyss=mix(vec3(.032,.021,.023),vec3(.072,.044,.036),smoothstep(.74,1.02,core));
      iris=mix(abyss,iris,smoothstep(1.-soft,1.+soft,core));
      iris*=(.39+.61*smoothstep(.1,11.8,a))*(.74+.26*smoothstep(.4,4.8,b));
      // Thin wet edge along the lower eyelid, tapering away at the tear duct.
      float water=exp(-sq((b-1.36-.17*sin(.39*q.x))/.72)-sq((q.x-3.*side)/18.));
      iris+=vec3(.531,.442,.325)*water*(.62+.38*thread);
      float duct=exp(-sq((q.x*side+25.)/4.76)-sq((q.y-3.)/4.9));
      iris=mix(iris,vec3(.52,.238,.163),duct*.54);
      iris+=vec3(.45,.356,.29)*duct*exp(-sq((b-1.76)/.99));
      // The reflected window slides across a curved tear film. It never
      // follows the pupil. Distort a brighter sliver at the inner pane.
      vec2 k=offset-vec2(11.2,-9.3)*reflection+vec2(2.5*side,0.);
      k+=vec2(n.x,n.y)*vec2(1.43,-1.84);
      vec2 disk=k/vec2(31.,25.);
      vec2 hemi=disk*(1.+.32*dot(disk,disk));
      vec2 mapUV=clamp(vec2(.49,.53)+hemi*vec2(.60,.67),.014,.986);
      vec3 room=texture2D(windowMap,mapUV,.44).rgb;
      float fresnel=pow(1.-clamp(n.z,0.,1.),3.);
      float overhead=1.-smoothstep(-10.,6.9,k.y);
      vec3 skyTint=mix(vec3(.82,.923,1.),vec3(1.,.754,.471),sky.x);
      vec3 sheen=mix(skyTint*.488,room*vec3(.967,1.,1.06),day);
      float visibility=smoothstep(.12,4.6,a)*smoothstep(.0,2.34,b);
      vec3 glaze=sheen*(.036+.145*overhead+.246*fresnel);
      glaze+=skyTint*.098*exp(-orb((k+vec2(2.4,8.2))/vec2(16.82,6.6)));
      vec2 lamp=k+vec2(4.34-side*.19,6.39+.48*side);
      lamp.x+=.248*lamp.y-.022*sq(lamp.y);
      lamp.y+=.18*lamp.x-.034*sq(lamp.x);
      float panes=exp(-sq(sq((lamp.x-.3)/5.48))-sq(sq(lamp.y/3.22)));
      panes*=.23+.77*smoothstep(.12,1.09,abs(lamp.x-.67));
      glaze+=skyTint*panes*(.127+.141*day-.037*side);
      glaze+=vec3(1.,1.,.997)*(.876-.093*side)*exp(-orb((lamp+vec2(1.96,.89))/vec2(1.41,1.19)));
      glaze+=skyTint*.462*exp(-orb((lamp-vec2(2.56,.23))/vec2(.87,1.35)));
      glaze+=skyTint*.315*exp(-orb((k-vec2(11.42,1.83))/vec2(1.04,.99)));
      glaze+=vec3(.115,.081,.054)*exp(-orb((k-vec2(6.43,10.))/vec2(5.3,1.74)));
      // Wide environment reflection under a sharper mullion and a cool
      // highlight from the curved tear meniscus. Both move with the view.
      vec2 wpos=lamp+vec2(.4,.62);
      float paneRim=exp(-sq(sq(wpos.x/6.44))-sq(sq(wpos.y/4.24)));
      float crossbar=smoothstep(.16,.74,abs(wpos.x-1.16))*smoothstep(.07,.52,abs(wpos.y+1.2));
      glaze+=skyTint*paneRim*crossbar*(.081+.096*day);
      glaze+=skyTint*vec3(.62,.83,1.)*exp(-sq((b-2.06)/.54)-sq((q.x+8.63+5.5*reflection.x)/5.6))*.34;
      glaze*=1.-.33*sky.y-.37*sky.z;
      glaze+=vec3(1.,.696,.366)*sky.y*.86*exp(-orb((k-vec2(6.3,-7.5))/vec2(2.2,2.59)));
      iris+=glaze*visibility*(1.+.14*velvet);
      iris+=vec3(.063,.034,.012)*exp(-sq((r-17.2)/1.5))*smoothstep(8.,16.,p.y);
      return mix(skin,iris,smoothstep(.28,1.67,edge));
    #endif
}

void main(){
  #ifdef WHISKER
    float r=fibre.y;
    float coverage=(1.-smoothstep(max(0.,r-.64),r+.61,abs(fibre.x)))*min(1.,1.73*r);
    float progress=smoothstep(.0,.16,fibre.z);
    vec3 ivory=mix(vec3(.738,.552,.413),vec3(1.,.976,.918),progress);
    float glow=.06*(.5+.5*cos(11.*fibre.z+P.y*23.));
    gl_FragColor=vec4(daylightTint(ivory,normalize(N)),coverage*(.677+glow)*(.60+.40*progress));
    return;
  #endif
  vec3 n=normalize(N),v=normalize(V);
  vec3 base=texture2D(coat,UV).rgb;
  float y=465.-100.*P.y, x=P.x*100.;
  if(P.z>2.23&&y<163.){
    vec2 px=vec2(254.+2.434*x+exp(-sq((y-121.)/19.)-sq(x/29.))*14.7+exp(-sq((y-92.)/16.))*3.3+exp(-sq((y-139.)/18.)-sq(x/31.))*8.,
                 470.5+2.5*y+1.9*smoothstep(54.,130.,y));
    float front=smoothstep(2.29,2.58,P.z)*smoothstep(66.,82.,y)*(1.-smoothstep(137.,160.,y));
    #ifdef EYES
      if(blink+sign(P.x)*lidOffset>.989)discard;
      front=1.;
    #endif
    if(front>.0)base=mix(base,eyelids(px,readArt(px),n),front);
  }
  vec3 sun=normalize(mix(vec3(-.66,.84,.65),vec3(-1.,.59,.25),day));
  #ifdef EYES
    gl_FragColor=vec4(mix(base,daylightTint(base,n),.694)*mix(vec3(.958,.928,.914),vec3(1.04,1.02,1.),.5+.5*dot(n,sun)),1.);
    return;
  #endif
  #if !defined(WHISKER) && !defined(EYES)
  float d=.5+.5*dot(n,sun);
  float rim=pow(max(0.,1.-max(0.,dot(n,v))),2.65);
  vec3 diffuse=vec3(.714,.727,.745)+d*vec3(.412,.38,.34)+day*vec3(.077,.067,.043)*(d-.21);
  vec3 light=vec3(1.,.818,.598)*rim*(.043+.219*d*d);
  float floorShade=.72+.28*smoothstep(.0,.19,height);
  float inside=1.-.23*(1.-smoothstep(.02,.27,abs(P.x)))*(1.-smoothstep(1.29,1.87,P.y));
  float chin=1.-.14*exp(-sq((P.y-3.05)/.25)-sq((P.z-2.38)/.32));
  // Short-range self-occlusion is carried per vertex from Blender. Warm rim
  // lighting is strongest where the window catches a moving silhouette.
  float shelter=1.-min(.34,ao*.95);
  float backlit=pow(1.-max(0.,n.z),3.)*smoothstep(-.05,.62,-n.x+.2*n.y);
  light+=vec3(1.,.751,.427)*day*backlit*.156;
  // Window key plus a broad, lower bounce from the cream rug. Let the
  // right cheek carry cooler sky light and retain the orange shadow colour.
  float facing=max(0.,dot(n,sun));
  float wrap=smoothstep(-.53,.48,dot(n,sun));
  diffuse*=mix(vec3(.929,.938,.988),vec3(1.048,1.028,1.009),wrap);
  diffuse+=vec3(.077,.049,.021)*max(0.,-n.y)*shelter;
  light+=vec3(.052,.036,.024)*sqrt(facing)*day*(1.-smoothstep(.35,.96,base.b));
  light+=vec3(.017,.026,.038)*smoothstep(.18,.94,n.x)*(1.-rim);
  vec3 col=(base*diffuse+light)*floorShade*inside*chin*shelter;
  #ifndef HAIRS
    float down=napSample(P,layAxis);
    float body=1.-smoothstep(1.95,2.56,P.z)*smoothstep(2.82,3.26,P.y);
    body*=1.-smoothstep(3.68,4.01,P.y);
    col+=down*(.48+.53*col)*body*(.93+.18*furContact.y)*(1.-.33*smoothstep(.54,.82,base.b));
  #endif
  // Short fibres change the sheen behind the pressure peak. The diffuse
  // response stays continuous across the roots of neighbouring strands.
  float lay=brushed.x,ruffle=brushed.y;
  col*=1.-.104*comb-.167*ruffle+.081*lay;
  col+=vec3(1.,.861,.72)*(.058*lay*(.48+rim)+.044*ruffle*d*d);
  float ax=abs(x);
  if(P.z>2.16&&y<185.){
    float nose=smoothstep(2.926,3.005,P.z)*(1.-smoothstep(.68,1.14,length(vec2(x/11.85,(y-119.)/7.52))));
    if(nose>.001)col=mix(col,noseLeather(col,n,v,sun,vec2(x,y)),nose);
    #ifndef HAIRS
      float mask=smoothstep(2.16,2.46,P.z)*(1.-smoothstep(149.,185.,y));
      float fiber=undercoat(x,y,P.z)*mask*(1.-nose);
      col+=fiber*(.66+.57*col);
    #endif
    if(P.z>2.62&&ax<31.&&y>112.&&y<152.){
      float front=smoothstep(2.62,2.79,P.z);
      // Root shadows and the philtrum sit below the guard hairs.
      float dots=texture2D(follicles,(P.xy-vec2(-.32,3.24))/vec2(.64,.24)).r;
      dots*=.73+.31*fuzz(vec2(x,y)*.68);
      float cleft=exp(-sq((x-.19*sin(.31*y))/.791)-sq((y-131.1)/6.76));
      float glow=exp(-sq((ax-1.11)/.62)-sq((y-127.6)/5.7));
      col*=1.-front*(dots*vec3(.247,.343,.362)+cleft*vec3(.097,.161,.157));
      col+=front*glow*vec3(.056,.039,.036);
      // The upper and lower edges share the exact cut made by splitLips.
      float lip=3.235+.032*exp(-sq(P.x/.183))-.025*exp(-sq((abs(P.x)-.098)/.075))+.015*exp(-sq((abs(P.x)-.21)/.066));
      float dy=P.y-lip;
      float seam=exp(-sq(dy/.0062))*(1.-smoothstep(3.5,18.9,ax));
      float blush=exp(-sq((dy+.003)/.014))*(1.-smoothstep(10.,22.2,ax));
      float light=exp(-sq((dy+.011)/.0038)-sq(ax/10.9));
      float opened=smoothstep(.01,.43,gape);
      col=mix(col,vec3(.656,.312,.278),front*blush*(.124+.51*opened));
      col=mix(col,vec3(.284,.093,.084),front*seam*(.263+.093*opened));
      col+=front*light*vec3(.047,.034,.024);
    }
    // A little bounced light under the pads and a soft roll-off on white fur.
    float warm=smoothstep(2.16,2.68,P.z);
    col+=warm*(1.-d)*vec3(.052,.042,.037)*smoothstep(.23,.74,base.g);
    col-=max(vec3(0.),col-.92)*.36*warm;
  }
  float pinna=smoothstep(3.89,4.47,P.y)*smoothstep(.21,.44,abs(P.x));
  col+=pinna*vec3(.119,.035,.021)*(.68+rim+day*.55);
  // Transmitted light at a thin ear edge warms the hairs facing away
  // from the window. Compress highlights before they turn into white patches.
  col+=vec3(.092,.017,.009)*pinna*day*smoothstep(.18,.98,1.-abs(n.z));
  col-=max(vec3(0.),col-.87)*.29;
  #ifdef HAIRS
    vec3 tangent=normalize(strand+vec3(.00001));
    vec3 halfway=normalize(sun+v);
    float glint=pow(max(0.,1.-sq(dot(tangent,halfway))),9.);
    float forward=pow(max(.0,1.-sq(dot(tangent,halfway)+.212)),28.);
    float silk=.063*glint*(.3+d)+.132*day*backlit+.067*forward*wrap*smoothstep(.16,.92,t);
    float pearl=smoothstep(.38,.8,base.b);
    float tint=mix(hairTone,.997,pearl*.54);
    col*=tint*mix(.891+.194*t,.957+.114*t,pearl);
    col+=silk*(.5+.5*t)*vec3(1.,.884,.674);
    col+=vec3(1.,.869,.737)*t*(.208*ruffle+.071*lay*glint);
    float softness=.676-.15*smoothstep(2.03,2.63,P.z)*smoothstep(2.72,3.28,P.y);
    gl_FragColor=vec4(daylightTint(col,n),cover*softness*(1.-.20*t));
  #else
    gl_FragColor=vec4(daylightTint(col,n),1.);
  #endif
  #endif
}`;

// One short-lived interaction. No saved affection meter or body changes.
function createCatResponse(){
  let effort=0,side=1,started=0,previous=null,when=-99,asking=-99,notice=false;
  let zone='',active=false,cooldown=-99;
  const permitted=z=>['头顶','脸颊','下巴','耳朵','胸口','后背','肚皮'].includes(z);
  function cancel(){
    effort=0;previous=null;active=false;asking=-99;notice=false;zone='';
  }
  function point(p,nextZone,t,first,quality=1){
    if(first||!active){
      if(t-when>1.3)effort=0;
      started=t;previous=null;asking=-99;notice=false;
    }
    active=true;
    if(!permitted(nextZone)||quality<.39){effort=0;started=t;}
    if(previous&&permitted(zone)&&permitted(nextZone)){
      const length=Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z);
      const speed=length/Math.max(.012,t-when);
      if(length<.48)effort+=quality*length*(speed>4.5?.17:.88);
    }
    if(Math.abs(p.x)>.085)side=Math.sign(p.x);
    previous={x:p.x,y:p.y,z:p.z};when=t;zone=nextZone;
  }
  function release(t){
    if(!active)return;
    active=false;previous=null;when=t;
    if(!permitted(zone))return;
    effort+=Math.min(1.15,t-started)*.72;
    if(t>=cooldown&&effort>=.78){
      asking=t+.29;notice=true;cooldown=t+3.35;effort=0;
    }
  }
  function sample(t){
    const dt=t-asking;
    const announce=notice&&dt>.12&&dt<.93;
    if(dt>.12)notice=false;
    const pulse=(peak,width)=>Math.exp(-(((dt-peak)/width)**2));
    // Look up for a moment, lean into the hand and give a slow blink on the way back.
    const approach=dt>0&&dt<2.9?Math.sin(Math.PI*Math.min(1,dt/1.79))**2:0;
    const blink=dt>0?Math.min(1,1.12*pulse(1.05,.414)):0;
    const purr=dt>-.32?.75*pulse(.79,1.27):0;
    return {approach,blink,purr,side,announce};
  }
  return {point,release,cancel,sample};
}

// Short, interruptible responses. All times are in animation seconds.
// Positive X is anatomical left, even when the player orbits the cat.
function createCloseness(){
 let sniff=-10,boopX=0,boopY=0,hover=0,armed=true,area='',since=-10,accepted=0;
 let peek=-10,cheek=1,paw=-10,pawSide=1,front=true,ear=-10,earSide=1;
 let callAt=-20,calls=0,lick=-10,lickX=0,visit=-10,visitAgain=0,nextLick=0;
 let firstLook=true,interest=-10,stopAt=-10,stroked=false;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>clamp(x)**2*(3-2*clamp(x));
 const pulse=(x,a,b)=>Math.exp(-(((x-a)/b)**2));
 const windowAt=(x,a,b,c,d)=>smooth((x-a)/(b-a))*(1-smooth((x-c)/(d-c)));
 const s={sniff:0,boop:0,dx:0,dy:0,peek:0,side:1,bump:0,press:0,chin:0,ear:0,listen:0,
   paw:0,pawSide:1,front:true,scratch:0,scratchSide:1,lick:0,lickX:0,flex:0,stretch:0,
   close:0,curious:0,look:0,notice:'',remember:'',sway:0,active:false,call,begin,release,
   reset,step,comeNear,welcome};
 function reset(){
   peek=sniff=paw=ear=lick=visit=interest=-10;
   hover=accepted=0;area='';armed=true;stroked=false;
 }
 function begin(t,z,p){
   area=z;since=t;accepted=0;peek=visit=lick=-10;stroked=false;
   if(z==='鼻尖'){
     sniff=t-.26;boopX=p.x*.35;boopY=.012;armed=false;
   }else sniff=-10;
   if(z==='爪子'&&t-paw>1.65){
     paw=t;pawSide=p.x<0?-1:1;front=p.z>.5;
   }
   if(z==='耳朵')earSide=p.x<0?-1:1;
 }
 function release(t,good,automatic){
   if(automatic&&good&&accepted>.68&&accepted<3.35&&t-lick>1.1&&
      (area==='脸颊'||area==='下巴'||area==='头顶')){
      peek=t; // One lid lifts before the chin comes looking for the finger.
   }
   area='';stroked=false;accepted=0;
 }
 function call(t,automatic){
   calls=automatic&&t-callAt<7.2?calls+1:1;callAt=t;
   if(calls===1)return 'walk';
   ear=t;earSide*=-1;
   return calls===2?'answer':'listen';
 }
 function welcome(t,play){if(firstLook){interest=t;firstLook=false;if(play)ear=t;}}
 function comeNear(t){
   if(t>=visitAgain){visit=t;visitAgain=t+52;}
 }
 function step(dt,t,{hand,zone,aim,still,auto,ready,busy,guard,warmth,playful,calm}){
   const ease=h=>1-Math.exp(-dt*h);
   const track=(key,w,h=12)=>{
     s[key]+=(w-s[key])*ease(h);
     if(Math.abs(s[key])<.00001)s[key]=0;
   };
   const free=!busy&&ready&&guard<.44;
   const ok=free&&hand.live&&hand.quality>.61&&area;
   s.notice='';s.remember='';
   if(busy||guard>.54){reset();s.lick=0;}
   if(hand.live&&area&&zone!==area){
     area=zone;since=t;accepted=0;stroked=false;
     if(zone==='耳朵')earSide=hand.side;
   }
   const near=aim&&Math.abs(aim.x)<.81&&aim.y>.58&&aim.y<1.49;
   if(!near||!still)armed=true;
   if(auto&&free&&near&&still&&armed&&!hand.live){
     hover+=dt;
     if(hover>.46){
       sniff=t;boopX=.114*aim.x;boopY=.088*(aim.y-.91);
       armed=false;hover=0;s.notice='smell';
     }
   }else hover=0;
   if(hand.live&&area){
     if(ok){
       const prior=accepted;accepted+=dt;
       if(Math.abs(hand.center.x)>.061)cheek=hand.side;
       if(accepted>=.68&&prior<.68){
         s.remember=zone==='脸颊'?(cheek<0?'right':'left'):zone==='下巴'?'chin':
                    zone==='头顶'?'head':zone==='后背'?'back':'';
       }
       // The tongue can only reach the lower part of the face.
       if(auto&&t>=nextLick&&zone==='下巴'&&accepted>1.86-.37*calm&&
          warmth>.28&&Math.abs(hand.center.x)<.29&&hand.sweep<.25){
         lick=t;nextLick=t+18;lickX=hand.center.x;s.notice='kiss';
       }
       if(hand.sweep>.22){stroked=true;stopAt=t;}
       if(auto&&stroked&&t-stopAt>.31&&accepted>.56&&zone==='脸颊'){
          peek=t-.13;stroked=false;
       }
     }else{accepted=0;stroked=false;lick=-10;}
   }
   if(!auto)peek=visit=interest=-10;
   const active=free&&auto;
   const dtN=t-sniff,dtW=t-peek,dtP=t-paw,dtE=t-ear;
   const chin=ok&&zone==='下巴',side=ok&&zone==='脸颊';
   const press=side?smooth(accepted/1.38)*(.82+.18*Math.sin(accepted*3.64)):0;
   track('chin',chin?smooth(accepted/2.4):0,5);
   track('press',press,8);track('sway',press*cheek,7);
   track('peek',active?pulse(dtW,.61,.30):0,21);
   track('bump',active?windowAt(dtW,.46,1.04,1.26,1.94):0);
   s.side=cheek;
   track('sniff',free?Math.max(pulse(dtN,.39,.076),pulse(dtN,.65,.088)):0,31);
   track('boop',free?windowAt(dtN,.04,.91,1.08,1.65):0);
   s.dx=s.boop*boopX;s.dy=s.boop*boopY;
   track('ear',pulse(dtE,.13,.091)+.46*pulse(dtE,.37,.102),29);
   s.listen=earSide*s.ear;
   s.pawSide=pawSide;s.front=front;
   track('paw',free?windowAt(dtP,.026,.23,.44,.84):0,26);
   track('stretch',active?windowAt(dtP,.91,1.34,1.56,2.11):0,16);
   const root=ok&&zone==='耳朵'&&hand.center.y<4.29;
   const scratch=root?windowAt(t-since,.55,.79,1.53,1.91):0;
   s.scratchSide=earSide;
   track('scratch',scratch*(.6+.4*Math.sin(19*(t-since))),29);
   track('flex',ok&&warmth>.25?smooth(accepted/.94)*(.5+.5*Math.sin(t*4.87+.7)):0,13);
   s.lickX=lickX;
   track('lick',active?windowAt(t-lick,.09,.24,.285,.51):0,38);
   track('close',auto&&!busy?windowAt(t-visit,.25,1.31,2.12,3.37):0,7);
   track('curious',active?windowAt(t-interest,.07,.66,1.95,2.76):0);
   s.look=s.curious*(.48+.52*playful);
   s.active=s.boop>.04||s.peek>.04||s.paw>.05||s.stretch>.06||s.close>.05;
   return s;
 }
 return s;
}

// Layer on the current pose. The palette is rebuilt every frame by motion;
// never accumulate bone offsets in the bind pose or across interruptions.
function createTouchRig(T,m,k){
 const pads=['paw.R','paw.L','hind_paw.R','hind_paw.L'].map(name=>m.index[name]);
 const toe=new T.Vector2(),loads=pads.map(()=>new T.Vector4());
 const mat=new T.Matrix4(),pivot=new T.Vector3(),r=new T.Matrix4();
 let press=0;
 function move(id,x,y,z){
    for(const a of [m.world[id].elements,m.palette[id].elements]){a[12]+=x;a[13]+=y;a[14]+=z;}
 }
 function tilt(id,axis,angle,origin=id){
    pivot.setFromMatrixPosition(m.world[origin]);
    if(axis==='x')r.makeRotationX(angle);else r.makeRotationY(angle);
    mat.makeTranslation(-pivot.x,-pivot.y,-pivot.z).premultiply(r);
    mat.elements[12]+=pivot.x;mat.elements[13]+=pivot.y;mat.elements[14]+=pivot.z;
    m.world[id].premultiply(mat);m.palette[id].premultiply(mat);
 }
 function step(dt,time,s,warm,carpet,active){
    const loose=(1-m.curl)*(1-m.belly)*(1-m.loaf);
    const stand=loose*(1-m.down)*(1-m.bow);
    const lean=s.sway*.055*loose;
    // Transfer weight through the scapulae, leaving planted wrists alone.
    if(lean||s.chin){
       move(m.index.neck,lean,.034*s.chin,.024*s.chin);
       move(m.index.chest,lean*.67,.017*s.chin,.017*s.chin);
       move(m.index.ribs,lean*.34,.008*s.chin,0);
       move(m.index['scapula.L'],lean*.29,-.31*lean,0);
       move(m.index['scapula.R'],lean*.29,.31*lean,0);
    }
    if(s.paw+s.stretch>.001){
       const j=pads[(s.front?0:2)+(s.pawSide>0?1:0)];
       const weight=loose*(s.front?1:stand*(1-m.sit));
       const up=.171*s.paw+.047*s.stretch,reach=.153*s.stretch-.132*s.paw;
       move(j,.024*s.pawSide*s.stretch*weight,up*weight,reach*weight);
       move(j-1,.012*s.pawSide*s.stretch*weight,.54*up*weight,.4*reach*weight);
       tilt(j,'x',.145*weight*(s.paw-.6*s.stretch));
       move(m.index.chest,-.044*weight*s.pawSide*s.paw,.013*s.paw*weight,0);
    }
    if(s.scratch>.001){
       const j=pads[s.scratchSide<0?2:3],a=s.scratch*loose*(1-.79*m.sit);
       move(j,.069*s.scratchSide*a,.142*a,.147*a);
       move(j-1,.045*s.scratchSide*a,.077*a,.075*a);
       move(j-2,.025*s.scratchSide*a,.042*a,.068*a);
       tilt(j,'x',.173*a);
    }
    const swing=stand*(1-m.sit)*(1-.86*m.strength);
    if(swing>.001){
       // Two joints turn the whole downstream chain, preserving tail length.
       const base=m.index.tail01,tip=m.index.tail05;
       const slow=(.175*Math.sin(.97*time)+.143*Math.sin(.68*time+1.4)+.19*s.curious)*swing;
       const flick=.38*swing*(s.listen+.68*s.bump*s.side+.47*warm*Math.sin(3.8*time));
       for(let j=base+1;j<=m.index.tail08;j++)tilt(j,'y',slow,base);
       for(let j=tip+1;j<=m.index.tail08;j++)tilt(j,'y',flick,tip);
    }
    // Spring back at the last point of contact rather than chasing a raised foot.
    const sink=carpet&&!active&&!k.active?loose*(1-m.bow):0;
    toe.copy(k.splay);
    let peak=0;
    for(let i=0;i<4;i++){
       const j=pads[i],b=m.world[j].elements,l=loads[i];
       const h=Math.max(0,b[13]-(i<2?.154:.159));
       // Keep the gait's landing time. A moving toe must clear the
       // fabric before the planted weight can act on it.
       const support=1-touchEase(h/.015);
       const w=sink*support*(.067+.29*m.down+.19*m.sit+.061*warm);
       if(w>.001){l.x=b[12];l.y=b[14]+.01;}
       l.z+=(w-l.z)*(1-Math.exp(-dt*(w>l.z?22:13)));
       if(l.z<.0005)l.z=0;
       peak=Math.max(peak,l.z);
       if(l.z>0){
          const weight=l.z*support;
          move(j,0,-.089*weight,0);move(j-1,0,-.038*weight,0);
       }
       if(i<2&&!k.active)toe.setComponent(i,.29*l.z+(.45*s.flex+.24*s.stretch*(s.pawSide===(i?1:-1)))*loose);
    }
    press=peak;
 }
 return {step,loads,toe,get loaded(){return press>.001;}};
}

// Optional brief pulses at inhalation and paw contact on supported phones.
function createPulse(button){
 let on=false,next=0,last=-10,held=false;
 function pulse(duration){
    try{navigator.vibrate(duration);}catch{button.classList.add('off');on=false;}
 }
 const supported=typeof navigator.vibrate==='function'&&matchMedia('(pointer: coarse)').matches;
 if(supported){
    button.classList.remove('off');
    try{on=localStorage.getItem('mikan.touch')==='on';}catch{}
    button.setAttribute('aria-pressed',String(on));
    button.onclick=()=>{
       on=!on;
       button.setAttribute('aria-pressed',String(on));
       try{localStorage.setItem('mikan.touch',on?'on':'off');}catch{}
       pulse(on?12:0);
    };
 }
 return (t,live,comfort,breath,beat)=>{
    if(!on||!live||document.hidden){held=false;return;}
    if(!held){held=true;next=t+.29;last=breath;}
    if(t>=next&&comfort>.24&&(beat||breath>.5&&last<=.5)){
       pulse(Math.round(7+5*comfort));next=t+.36;
    }
    last=breath;
 };
}

// The host supplies an authenticated, account-scoped adapter. The standalone
// game has a different store and never uses an online player's preferences.
function createFamiliarity(account=globalThis.mikanAccount){
 const key='mikan.private.v1';
 const names=['chin','left','right','head','back','play'];
 let values={},loaded=false,returning='',changed=false,queue=Promise.resolve(),failure=false;
 let previous=-10;
 const read=()=>{
   try{return JSON.parse(localStorage.getItem(key)||'{}');}catch{return {};}
 };
 const weight=n=>values[n]||0;
 const favorite=()=>names.reduce((a,n)=>weight(n)>weight(a)?n:a,'');
 function apply(data){
    values={};
    for(const n of names)if(Number.isFinite(data?.[n]))values[n]=Math.min(10,Math.max(0,data[n]));
    failure=false;
 }
 async function load(){
    try{
       apply(account?await account():read());
       returning=favorite();
    }catch{failure=true;}
    loaded=true;
 }
 function learn(kind,time){
    if(!names.includes(kind)||time-previous<1.25)return;
    previous=time;
    queue=queue.then(async()=>{
       if(!account)apply(read());
       for(const n of names)values[n]=Math.round(weight(n)*90)/100;
       values[kind]=Math.min(10,weight(kind)+1);
       try{
         if(account)apply(await account(kind));
         else localStorage.setItem(key,JSON.stringify(values));
       }catch{failure=true;} // Keep local reactions available during an outage.
    });
 }
 function greeting(t,idle){
    if(changed)return '';
    if(!idle||t>7){changed=true;return '';}
    if(!loaded||t<1.48)return '';
    changed=true;
    return returning;
 }
 queue=load();
 return {
   learn,greeting,weight,favorite,get synced(){return loaded&&!failure;},flush:()=>queue,
   get playful(){return Math.min(1,weight('play')*.48);},
   get calm(){return Math.min(1,(weight('chin')+weight('left')+weight('right')+weight('head')+weight('back'))*.25);},
   get favFace(){
     const v=Math.max(weight('chin'),weight('left'),weight('right'));
     if(!v)return null;
     return v===weight('chin')?0:v===weight('left')?1:-1;
   }
 };
}

// Evaluate the uniformly sampled translation/quaternion tracks from rig.py.
// A single matrix palette drives coat, eyes, whiskers and the picking surface.
function createMotion(T,model,attr){
 const skin=model.skins[0],joints=skin.joints;
 const bind=attr(skin.inverseBindMatrices).array;
 const inverse=joints.map((_,i)=>new T.Matrix4().fromArray(bind,16*i));
 const world=joints.map(()=>new T.Matrix4()),palette=joints.map(()=>new T.Matrix4());
 const parent=joints.map(()=>-1);
 const index={};
 joints.forEach((node,i)=>{
    index[model.nodes[node].name]=i;
    for(const id of model.nodes[node].children||[])parent[joints.indexOf(id)]=i;
 });
 const clips={};
 for(const action of model.animations){
   const times=attr(action.samplers[0].input).array;
   const tracks=joints.map(()=>({}));
   for(const {target,sampler} of action.channels){
     tracks[joints.indexOf(target.node)][target.path]=attr(action.samplers[sampler].output).array;
   }
   clips[action.name]={duration:times[times.length-1],last:times.length-1,tracks};
 }
 const position=new T.Vector3(),next=new T.Vector3(),unit=new T.Vector3(1,1,1);
 const orientation=new T.Quaternion(),end=new T.Quaternion(),curl=new T.Quaternion(),xAxis=new T.Vector3(1,0,0);
 const starts={walk:'stand',stroll:'stand',rub:'stand',wash:'sit',yawn:'sit',nod:'loaf',knead:'down',pounce:'down',kick:'down'};
 // Each sustained pose is the end of one reversible clip.
 const from={sit:'stand',down:'stand',bow:'stand',belly:'down',loaf:'down',curl:'loaf'};
 function contains(child,ancestor){
   while(child&&child!==ancestor)child=from[child];
   return child===ancestor;
 }
 function endpoint(){return phase===0?from[edge]:phase===1?edge:null;}
 const state={palette,world,index,goal:'stand',sit:0,down:0,bow:0,belly:0,loaf:0,curl:0,
              action:'',progress:0,strength:0,travel:0,rising:false,footfalls:0,settled:true,request,step,stop};
 const paws=[index['paw.L'],index['paw.R']];
 const pads=[...paws,index['hind_paw.L'],index['hind_paw.R']];
 let lifted=0;
 let edge='sit',phase=0,hold=0,cancel=0;
 function request(goal){
    if(goal==='rise')goal='stand';
   if(goal!=='stand'&&!Object.hasOwn(clips,goal))throw Error('未知的动作');
    state.goal=goal;hold=0;state.settled=false;
 }
 function stop(){
   if(starts[state.goal])request(starts[state.goal]);
 }
 // Ordinary poses are edges of a small tree. Each gesture starts and ends at
 // its parent pose. Changing our mind during a gesture returns us to that pose.
 function advance(dt){
   while(dt>0){
     if(state.action){
       const name=state.action,clip=clips[name];
       const rate=name===state.goal?1:name==='stroll'?3.15:2.28;
       if(name!==state.goal||cancel>0){
         // Finish the current step on the floor. Other gestures blend out.
         if(name==='walk'||name==='stroll')dt*=rate;
         else{
           cancel=Math.min(1,cancel+dt/(name==='wash'?.49:.29));
           state.strength=1-cancel*cancel*(3-2*cancel);
           if(cancel<1)return;
           dt=0;
         }
       }
       const left=(1-state.progress)*clip.duration;
       if(!cancel&&dt<left){state.progress+=dt/clip.duration;return;}
       dt=cancel?0:(dt-left)/rate;
       state.action='';state.progress=state.strength=cancel=0;
       if(state.goal===name)state.goal=starts[name];
       continue;
     }
     const goal=starts[state.goal]||state.goal;
     const here=endpoint();
     if(here===goal){
       if(starts[state.goal]){
         state.action=state.goal;state.progress=0;state.strength=1;continue;
       }
       if(goal==='bow'){
         const pause=Math.min(dt,2.25-hold);hold+=pause;dt-=pause;
         if(hold>=2.25){request('stand');continue;}
       }
       return;
     }
     if(here){
       // At a fork, descend towards the requested child or go up to
       // the common parent. A request mid-clip just changes direction.
       let next=goal;
       while(next!=='stand'&&from[next]!==here)next=from[next];
       if(next==='stand'){edge=here;phase=1;}
       else{edge=next;phase=0;}
     }
     const forward=contains(goal,edge);
     // At full extension the chin rises before the paws come back. If
     // interrupted partway along either path, retrace only that path.
     if(edge==='bow'&&phase===1&&!forward)state.rising=true;
     const pace=forward?1:edge==='curl'?1.56:edge==='loaf'?1.39:1;
     const duration=clips[state.rising?'rise':edge].duration/pace;
     const boundary=forward?1:0;
     const left=Math.abs(boundary-phase)*duration;
     if(dt<left){phase+=dt/duration*(forward?1:-1);return;}
     dt-=left;phase=boundary;state.rising=false;
   }
 }
 function step(dt,time=0,tickle=0,dozing=null,respiration=null){
   advance(dt);
   const weight=phase*phase*(3-2*phase);
   state.sit=edge==='sit'?weight:0;
   state.down=edge==='down'?weight:contains(edge,'down')?1:0;
   state.loaf=edge==='loaf'?weight:edge==='curl'?1:0;
   state.curl=edge==='curl'?weight:0;
   state.bow=edge==='bow'?weight:0;
   state.belly=edge==='belly'?weight:0;
   state.settled=!state.action&&state.goal===endpoint();
   state.travel=0;
   const clip=clips[state.action||(state.rising?'rise':edge)];
   const s=clip.last*(state.action?state.progress:state.rising?1-phase:phase),i=Math.min(clip.last-1,Math.floor(s)),k=s-i;
   for(let j=0;j<joints.length;j++){
     const {translation:p,rotation:q}=clip.tracks[j];
     position.fromArray(p,i*3).lerp(next.fromArray(p,i*3+3),k);
     orientation.fromArray(q,i*4).normalize().slerp(end.fromArray(q,i*4+4).normalize(),k);
     if(cancel){
       position.lerp(next.fromArray(p),1-state.strength);
       orientation.slerp(end.fromArray(q).normalize(),1-state.strength);
     }
     // Rebase on the travelling pelvis. The camera uses the extracted distance
     // while the GLB retains its real forward displacement for other viewers.
     if(!j&&(state.action==='walk'||state.action==='stroll')){
       state.travel=position.z-p[2];position.z=p[2];
     }
     if(state.belly&&paws.includes(j)){
       const a=state.belly**3*(.052*Math.sin(time*2.8+j)+tickle*(.28+.2*Math.sin(8.6*time+j)));
       orientation.multiply(curl.setFromAxisAngle(xAxis,a));
       position.y+=a*.117;position.z-=a*.17;
     }
     world[j].compose(position,orientation,unit);
     if(parent[j]>=0)world[j].premultiply(world[parent[j]]);
   }
   // Do not pass the breathing offset down to the paw targets. Front feet
   // remain planted as the shoulders yield and the rib cage expands.
   if(state.bow>0){
     const breath=state.bow**3*(respiration===null?Math.sin(2.27*time):2*respiration-1);
     const load=state.bow**3*Math.sin(3.51*time+.6);
     world[index.ribs].elements[13]+=.026*breath;
     world[index.chest].elements[13]+=.038*breath;
     world[index.chest].elements[12]+=.024*load;
     world[index.neck].elements[13]+=.03*breath;
     world[index.head].elements[13]+=.028*breath;
     world[index['scapula.L']].elements[13]+=.029*breath+.036*load;
     world[index['scapula.R']].elements[13]+=.029*breath-.036*load;
   }
   if(dozing&&dozing.weight>0){
     // Rib motion is independent of limb IK. Raise the upper side slightly
     // more when curled, keeping the chin on the paw between little peeks.
     const breath=dozing.weight*(respiration??(.5-.5*Math.cos(1.89*time+.13*Math.sin(time*.74))));
     const peek=dozing.peek;
     world[index.ribs].elements[13]+=.051*breath;
     world[index.ribs].elements[12]-=.028*breath*state.curl;
     world[index.chest].elements[13]+=.036*breath;
     world[index.neck].elements[13]+=.024*breath+.048*peek;
     world[index.head].elements[13]+=.014*breath+.084*peek;
     world[index['scapula.L']].elements[13]+=.034*breath;
     world[index['scapula.R']].elements[13]+=.018*breath;
   }
   // Only a real lift followed by a landing sounds a pad. Use the
   // current transforms, including reversals, instead of periodic timers.
   state.footfalls=0;
   if(state.action==='stroll'||state.action==='walk'||state.bow>0){
     for(let i=0;i<pads.length;i++){
       const altitude=world[pads[i]].elements[13]-(i<2?.154:.159);
       if(altitude>.076)lifted|=1<<i;
       if(altitude<.012&&lifted&(1<<i)){
          state.footfalls|=1<<i;lifted&=~(1<<i);
       }
     }
   }else lifted=0;
   for(let j=0;j<joints.length;j++){
     palette[j].multiplyMatrices(world[j],inverse[j]);
   }
 }
 step(0);
 return state;
}

// Positions are in bind space on entry. No per-vertex allocations on pointer moves.
function skinPoints(points,indices,weights,palette){
 for(let p=0,v=0;p<points.length;p+=3,v+=4){
    const x=points[p],y=points[p+1],z=points[p+2];
    let X=0,Y=0,Z=0;
    for(let i=v;i<v+4;i++){
       const w=weights[i];if(!w)break;
       const m=palette[indices[i]].elements;
       X+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
       Y+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
       Z+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
    points[p]=X;points[p+1]=Y;points[p+2]=Z;
 }
}

// Session-only behaviour. No wall-clock timers, storage or growth.
// A manual request always replaces an invitation or a queued belly roll.
function createLife(random=Math.random){
  let wait=11,invitation=false,rollIn=-1,comfort=0,stroke=0,petting=false;
  let back=0,biscuits=-1;
  let first=true,last='',previous='',cooldown=0;
  const life={automatic:true,get inviting(){return invitation;},get rolling(){return rollIn>=0||biscuits>=0;},toggle,queue,touch,release,interrupt,step};
  const loves=new Set(['脸颊','下巴','头顶','耳朵','胸口','后背']);
  function interrupt(delay=26){
    wait=delay;invitation=false;back=0;biscuits=-1;rollIn=-1;stroke=0;petting=false;
  }
  function toggle(on){
    life.automatic=on;
    interrupt(on?7:35);comfort=0;
  }
  function queue(name){
    interrupt(33);
    invitation=name==='walk';comfort=0;
  }
  function touch(zone,begin){
    if(begin||!petting){interrupt(25);petting=true;}
    if(!loves.has(zone)){stroke=0;comfort=0;}
  }
  function release(allow,lying=false){
    // A slow pet on the back, while already resting, is a different
    // invitation to a long chin rub. Cancel if another action takes over.
    if(life.automatic&&allow&&lying&&petting&&back>=2.18&&cooldown<=0){
       biscuits=.62;comfort=0;stroke=0;
    }
    back=0;
    if(petting&&allow&&stroke>.35)comfort+=Math.min(stroke,5);
    if(life.automatic&&comfort>=3.4&&cooldown<=0&&allow){
       rollIn=.82;comfort=0;
    }
    petting=false;stroke=0;wait=24;
  }
  function pick(pose){
    // Choose an action compatible with the last posture, avoiding short loops.
    const options=pose==='stand'?['walk','wash','rub','bow','sit','nap']:
        pose==='sit'?['wash','yawn','down','walk','nap']:
        pose==='down'?['wash','yawn','walk','bow','nap']:['down','walk'];
    const varied=options.filter(x=>x!==last&&x!==previous);
    const choices=varied.length?varied:options.filter(x=>x!==last);
    return choices[Math.floor(random()*choices.length)];
  }
  function step(dt,motion,zone,busy,quality=1){
    cooldown=Math.max(0,cooldown-dt);
    if(petting){
       back=zone==='后背'&&quality>.62?back+dt:0;
       if(loves.has(zone))stroke=quality<.33?Math.max(0,stroke-1.4*dt):stroke+dt*quality;
       return '';
    }
    if(busy)return '';
    comfort=Math.max(0,comfort-dt*.102);
    if(invitation&&motion.settled&&motion.goal==='stand'){
       invitation=false;wait=19;return 'rub';
    }
    if(!life.automatic||invitation||!motion.settled)return '';
    if(biscuits>=0){
       biscuits-=dt;
       if(biscuits<=0){
         biscuits=-1;
         if(motion.goal==='down'){cooldown=21;wait=25;return 'knead';}
       }
       return '';
    }
    if(rollIn>=0){
       rollIn-=dt;
       if(rollIn<=0){
         rollIn=-1;
         if(motion.goal!=='belly'){cooldown=26;wait=31;return 'belly';}
       }
       return '';
    }
    wait-=dt;
    if(wait>0)return '';
    const choice=first&&motion.goal==='stand'?'walk':pick(motion.goal);
    first=false;previous=last;last=choice;
    invitation=choice==='walk';wait=14+random()*12;
    return choice;
  }
  return life;
}

// Synchronise the closed eyes and oral articulation with the bone clips.
function expression(action,p,strength){
  const ease=(a,b)=>{
     const u=Math.max(0,Math.min(1,(p-a)/(b-a)));
     return u*u*(3-2*u);
  };
  const wave=(a,b,c)=>ease(a,b)*(1-ease(b,c));
  const envelope=ease(0,.17)*(1-ease(.87,1))*strength;
  const wash=action==='wash'?envelope:0;
  const yawn=action==='yawn'?envelope:0;
  const rub=action==='rub'?envelope:0;
  const lick=wash*(wave(.219,.264,.305)+wave(.302,.352,.393));
  const wipe=wash*(wave(.391,.508,.636)+wave(.654,.739,.839));
  const open=yawn*ease(.158,.506)*(1-ease(.609,.84));
  const blink=Math.max(yawn*ease(.085,.334)*(1-ease(.684,.954)),
    wash*(.37+.72*wipe+.68*lick),rub*1.18*wave(.148,.564,.914));
  return {wash,yawn,rub,lick,wipe,blink,open};
}

// A short memory of recent contact, play, rest and meals. These values
// affect gestures, never body proportions or the player's access to a verb.
function createTemper(){
 let route=[],delay=0,wasKneading=false,kindness=0,missTime=0;
 const clip=x=>Math.min(1,Math.max(0,x));
 const m={spark:0,fatigue:0,comfort:0,guard:0,miss:0,doze:0,flick:0,breath:0,
    get pending(){return route.length>0;},get plans(){return route.map(a=>a[0]);},
    clear,finishPlay,meal,step};
 function clear(){route=[];delay=kindness=0;}
 function plan(list){
   route=list;
   delay=list[0][1];
 }
 function finishPlay(automatic,tries){
    if(automatic&&tries>0){
       if(m.fatigue>.46||tries>=2){
          plan([['wash',1.8],['yawn',.91],['down',.86],['nap',2.45]]);
       }else plan([['walk',3.85],['ask',.84]]);
    }
 }
 function meal(kind,automatic){
    m.comfort=clip(m.comfort+(kind==='water'?.21:.39));
    m.spark=clip(m.spark+.16);
    if(automatic)plan(kind==='treat'?[['walk',2.5],['ask',1.18]]:
       kind==='water'?[['wash',2.9]]:[['wash',2.1],['down',1.2],['knead',1.52]]);
 }
 function step(dt,{motion,hand,nap,hunt,act,zone,blocked,automatic,lesson=false,feeding=false}){
    const smooth=rate=>1-Math.exp(-dt*rate);
    const asleep=nap.phase==='sleep',play=hunt.active;
    const contact=hand.live&&!lesson&&!asleep&&!play&&!feeding;
    const soft=contact&&hand.quality>.62&&!['爪子','鼻尖','尾巴'].includes(zone);
    const tense=act.notice==='pause'||(contact&&hand.rough>.72);
    const kneading=motion.action==='knead'&&motion.goal==='knead';
    const jump=play&&(hunt.sound&1)!==0,kick=play&&(hunt.sound&8)!==0;
    const busy=play||feeding||lesson||nap.active;
    if(!automatic||busy)clear();
    m.guard=clip(m.guard*Math.exp(-dt*.26)+(tense?dt*1.27:0));
    if(act.notice==='pause'){
       m.guard=1;m.comfort*=.11;
       if(automatic&&!busy)plan([['walk',4.1],['ask',1.4]]);
    }
    m.comfort=clip(m.comfort*Math.exp(-dt*(tense?1.36:.046))+
       (soft?.225:kneading?.068:motion.action==='rub'?.155:0)*dt*(1-m.guard));
    if(play){
       if(hunt.phase==='miss')missTime=2.2;
    }
    missTime=Math.max(0,missTime-dt);
    m.miss+=(Number(missTime>0)-m.miss)*smooth(5.3);
    m.spark=clip(m.spark+((play?.48+.41*hunt.flutter+.15*m.miss:tense?.68:0)-m.spark)*smooth(play?5.6:.47)+(jump?.29:0));
    m.fatigue=clip(m.fatigue+dt*(asleep?-.112:play?.023:motion.action==='stroll'?.042:-.004)+(jump?.172:kick?.042:0));
    m.doze+=((busy||contact?0:clip((m.fatigue-.18)*1.34+.31*m.comfort)) -m.doze)*smooth(1.7);
    m.breath+=dt*(2.6+3.9*m.spark+1.13*m.fatigue);
    m.flick+=dt*(3.73+7.6*m.spark+1.82*m.guard);
    if(kneading&&soft)kindness+=dt;
    if(wasKneading&&!kneading){
       if(automatic&&!busy&&motion.settled&&motion.goal==='down'&&
          (kindness>.62||m.comfort>.67))plan([['nap',2.53]]);
       kindness=0;
    }
    wasKneading=kneading;
    if(!route.length||!automatic||blocked||busy||hand.live||!motion.settled)return '';
    delay-=dt;if(delay>0)return '';
    const [next]=route.shift();delay=route.length?route[0][1]:0;
    return next;
 }
 return m;
}

// Local attention and contact history. Recent touches take precedence over recalled preferences.
// Anchor the pointer in eye spans on the projected head, not in screen quarters.
// The axis follows the rolled head in a tilted pose.
function faceTarget(cursor,left,right){
 const dx=right.x-left.x,dy=right.y-left.y,len2=dx*dx+dy*dy;
 if(len2<16)return null;
 const u=2*cursor.x-left.x-right.x,v=2*cursor.y-left.y-right.y;
 return {x:(u*dx+v*dy)/len2,y:(v*dx-u*dy)/len2};
}
function createAttention(memory=null){
 let phase='',age=0,side=1,place=1,requested=false,notice='',lastOffer=-1;
 let dwell=0,watching='',armed=true,rest=0,returnIn=0,repeat=0;
 let strain=0,incident=0,contact=null;
 const favourites=[0,0,0]; // left cheek, chin, right cheek
 const facePlace=(zone,x)=>zone==='下巴'?0:zone==='脸颊'&&Math.abs(x)>.105?Math.sign(x):null;
 const clamp=x=>Math.min(1,Math.max(0,x));
 const ramp=x=>clamp(x)**2*(3-2*clamp(x));
 const pulse=(t,mid,w)=>Math.exp(-(((t-mid)/w)**2));
 const pose={};
 const api={get phase(){return phase;},get busy(){return !!phase;},get requested(){return requested;},
  get wary(){return phase==='away';},get offering(){return phase==='offer'?place:null;},
  get tracking(){return dwell>0;},request,abort,enter,leave,step};
 function change(next){
   phase=next;age=0;dwell=0;watching='';
   if(!next)requested=false;
 }
 function abort(){
   change('');notice='';contact=null;returnIn=0;
   armed=true;strain=0;incident=0;
 }
 function prefer(){
   const best=Math.max(...favourites);
   if(best<.32)return memory?.favFace??(lastOffer===1?-1:1);
   return favourites.indexOf(best)-1;
 }
 function request(){
   if(phase==='away'||contact)return false;
   returnIn=0;requested=true;armed=false;
   change('wait');return true;
 }
 function offer(){
   change('offer');lastOffer=place;repeat=13;
   notice=place===0?'chin':'cheek';
 }
 // A touch takes precedence immediately. Only a soft contact on the
 // offered side earns the second, answering head rub.
 function enter(zone,x){
   const matched=phase==='offer'&&facePlace(zone,x)===place;
   contact={matched,time:0,soft:0,bad:false,answered:false,zone,x,spot:facePlace(zone,x)};
   dwell=0;watching='';returnIn=0;armed=false;notice='';
   if(phase!=='away')change('');
 }
 function recoil(x){
   if(phase==='away'||incident>0)return;
   side=Math.abs(x)>.05?Math.sign(x):side;
   change('away');requested=false;returnIn=0;strain=0;incident=4.9;
   notice='pause';
   if(contact)contact.bad=true;
 }
 function leave(allow){
   if(!contact)return false;
   const c=contact;
   contact=null;rest=.92;
   if(!allow||phase==='away')return false;
   if((c.zone==='尾巴'||c.zone==='鼻尖')&&c.time<.52){
     strain+=.82;
     if(strain>=1.86)recoil(c.x);
   }
   if(phase==='away'||c.bad)return false;
   if(c.spot!==null&&c.soft>.21){
      const slot=c.spot+1;
      for(let i=0;i<3;i++)favourites[i]*=.73;
      favourites[slot]=Math.min(4,favourites[slot]+Math.min(1.68,c.soft));
   }
   if(c.soft>.87&&repeat<=0&&c.spot!==null)returnIn=2.88;
   return true;
 }
 function contactStep(dt,hand,zone){
   const c=contact;
   c.time+=dt;
   const x=hand.center.x;
   c.zone=zone;c.x=x;
   if(phase==='away'){c.bad=true;return;}
   const spot=facePlace(zone,x);
   if(c.spot!==spot){c.soft=0;c.spot=spot;c.matched=false;}
   if(hand.quality>.61&&spot!==null)c.soft+=dt;
   if(hand.rough>.57){
     if(!c.bad){strain+=.77;c.bad=true;}
     strain+=dt*.96;
     if(strain>=1.86)recoil(x);
   }else if(hand.quality>.85&&c.time>.54)strain=Math.max(0,strain-dt*.8);
   if(c.matched&&!c.answered&&c.soft>=.16&&!c.bad){
     c.answered=true;change('answer');notice='again';
   }
 }
 function follow(dt,aim){
   const reach=Math.abs(aim.x);
   const eyes=reach<1.18&&Math.abs(aim.y)<.53;
   const cheek=reach>1.16&&reach<2.91&&aim.y>-.32&&aim.y<1.32;
   const next=eyes?'eyes':cheek?(aim.x>0?'right':'left'):'';
   if(!next||next!==watching){watching=next;dwell=0;}
   if(!next)return;
   dwell+=dt;
   if(dwell<(eyes?1.05:.75))return;
   place=eyes?prefer():Math.sign(aim.x);
   side=place||side;armed=false;
   change(eyes?'blink':'seek');
 }
 function step(dt,{automatic,ready,blocked,rolling,aim,still,hand,zone}){
   repeat=Math.max(0,repeat-dt);rest=Math.max(0,rest-dt);incident=Math.max(0,incident-dt);
   strain=Math.max(0,strain-dt*.18);
   for(let i=0;i<3;i++)favourites[i]*=Math.exp(-dt/65);
   if(blocked){
     if(phase||contact||returnIn||dwell)abort();
     return sample();
   }
   if(contact&&hand.live)contactStep(dt,hand,zone);
   if(!aim||!still)armed=true;
   if(!automatic||rolling)returnIn=0;
   if(phase==='wait'){
     if(ready){
       place=prefer();side=place||side;change('blink');
     }
   }else if(phase){
     age+=dt;
     if(phase==='blink'){
       if(age>=.49&&age-dt<.49)notice='blink';
       if(age>=2.21)offer();
     }else if(phase==='seek'&&age>=1.14)offer();
     else if(phase==='offer'&&age>=3.75){change('');rest=4.2;}
     else if(phase==='answer'&&age>=1.48)change('');
     else if(phase==='away'&&age>=2.43&&!contact){change('recover');notice='back';}
     else if(phase==='recover'&&age>=1.45){change('');rest=2.2;}
   }else if(!contact&&ready&&!rolling&&automatic){
     if(returnIn>0){
       returnIn=Math.max(0,returnIn-dt);
       if(!returnIn){
          place=prefer();side=place||side;change('seek');armed=false;
       }
     }else if(aim&&still&&armed&&rest<=0)follow(dt,aim);
     else dwell=0;
   }else dwell=0;
   return sample();
 }
 // Action curves use seconds. Move ears and eyes first, then the head,
 // then the muzzle. The body rig still owns all four paw contacts.
 function sample(){
   const t=age;
   let yaw=0,tilt=0,roll=0,x=0,y=0,z=0,blink=0,ear=0,tail=0,sniff=0;
   let purr=0,lock=0,lookX=0,lookY=0,marker=0,avoid=0,soft=0;
   const wave=(a,b,c,d)=>ramp((t-a)/(b-a))*(1-ramp((t-c)/(d-c)));
   if(phase==='blink'){
     lock=ramp(t/.21);
     const nod=wave(.23,.99,1.27,2.17);
     blink=wave(.34,.91,1.24,2.05);
     soft=.46*nod;
     tilt=.104*nod;roll=.055*side*nod;z=.068*nod;
     ear=-.046*lock+.119*pulse(t,.34,.14);
     tail=side*.47*nod;
   }
   if(phase==='seek'){
     lock=ramp(t/.16);
     const peek=wave(.07,.61,.82,1.23);
     lookX=side*.64*peek;lookY=.29*peek;
     yaw=side*.184*peek;roll=-side*.083*peek;
     z=.12*peek;tilt=.052*peek;
     ear=.108*pulse(t,.26,.16);
     sniff=.74*pulse(t,.54,.094)+.61*pulse(t,.889,.099);
   }
   if(phase==='offer'){
     const lift=wave(0,.73,2.73,3.75);
     const reach=lift*(.76+.24*pulse(t,1.66,.35));
     const chin=place===0;
     lock=lift;lookX=.44*place*lift;lookY=lift*(chin?.36:.12);
     x=.194*place*reach;y=.042*lift;z=.176*reach;
     tilt=-(chin?.244:.092)*reach;
     roll=-.279*place*lift;yaw=-.087*place*lift;
     ear=.114*lift+.047*pulse(t,1.95,.15);
     blink=lift*(.18+.498*pulse(t,1.48,.389));
     tail=.55*side*lift;soft=.69*lift;
     marker=wave(.37,.78,2.82,3.35);
   }
   if(phase==='answer'){
     const press=wave(.0,.32,.64,1.48);
     x=.104*place*press;z=.125*press;
     roll=-.138*place*press;tilt=-.065*press;
     soft=press;blink=press;purr=press;
     tail=side*.68*press;
   }
   if(phase==='away'){
     avoid=ramp(t/.20);
     const pull=ramp(t/.48)*(.86+.14*Math.cos(2.26*t));
     lock=avoid;lookX=-side*.811*avoid;lookY=.092*pull;
     tilt=.069*pull;yaw=-side*.462*pull;roll=side*.091*pull;
     x=-.125*side*pull;z=-.193*pull;
     blink=.54*pulse(t,.178,.119);
     ear=.34*avoid;tail=1.12*side*avoid*Math.sin(9.7*t)*Math.exp(-.96*t);
   }
   if(phase==='recover'){
     lock=1-ramp((t-.89)/.55);
     yaw=-.286*side*(1-ramp(t/.95));
     lookX=.33*side*pulse(t,.42,.24);
     roll=-.089*side*pulse(t,.93,.32);
     ear=.097*pulse(t,.34,.128);
     blink=.78*pulse(t,.86,.224);
   }
   Object.assign(pose,{phase,side,place,yaw,tilt,roll,x,y,z,blink,ear,tail,sniff,purr,
     lock,lookX,lookY,marker,avoid,soft,notice});
   notice='';
   return pose;
 }
 return api;
}

// The sleep sequence follows actual animation endpoints. Camera changes and
// a hand brushing the fur must not restart a clip or schedule a belly roll.
function createNap(motion,random=Math.random){
 let phase='',elapsed=0,held=0,sincePet=10,duration=0,nextEar=0,earSide=1,opening=0;
 const n={get active(){return !!phase;},get phase(){return phase;},
    get automatic(){return duration>0;},eyes:0,weight:0,peek:0,twitch:0,
    start,wake,cancel,pet,step};
 const ease=(x,a,b)=>{
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
 };
 const bump=(x,a,b,c)=>ease(x,a,b)*(1-ease(x,b,c));
 function enter(state){phase=state;elapsed=0;}
 function start(auto=false){
    enter('tuck');held=0;sincePet=10;
    duration=auto?24+random()*13:0;
    motion.request('loaf');
 }
 function cancel(){
    enter('');duration=held=n.peek=n.twitch=0;sincePet=10;
 }
 function wake(){
    if(!phase||phase==='wake')return;
    const target=phase==='tuck'&&!motion.loaf?'down':'loaf';
    opening=n.eyes;enter('wake');
    motion.request(target);
 }
 function pet(side){
    if(!phase||phase==='wake')return;
    if(sincePet<2.26){wake();return;}
    held=0;sincePet=0;earSide=side<0?-1:1;
 }
 function step(dt,contact=false){
    if(!phase){
       n.weight*=Math.exp(-dt*6.4);
       if(n.weight<.001)n.weight=n.eyes=0;
       return;
    }
    sincePet+=dt;held=contact?held+dt:0;
    if(held>=1.14)wake();
    if(phase!=='tuck'||motion.settled)elapsed+=dt;
    if(phase==='tuck'&&elapsed>=.55){
       enter('nod');motion.request('nod');
    }else if(phase==='nod'&&motion.settled){
       enter('curl');motion.request('curl');
    }else if(phase==='curl'&&motion.settled){
       enter('sleep');nextEar=1.84+random()*1.5;
    }else if(phase==='sleep'&&duration&&elapsed>duration&&sincePet>3.9){
       wake();
    }
    const p=motion.action==='nod'?motion.progress:0;
    let eyes=1;
    if(phase==='tuck')eyes=.28*motion.loaf+.18*ease(elapsed,0,.54);
    if(phase==='nod'){
       // Catch the first nod just before the second, longer one.
       eyes=.46+.54*bump(p,.02,.275,.462)+.54*ease(p,.462,.731);
    }
    if(phase==='curl')eyes=1-.23*bump(motion.curl,.05,.29,.66);
    if(phase==='wake')eyes=opening*(1-ease(elapsed,.13,1.4))+.19*bump(elapsed,.84,.99,1.22);
    const peek=phase==='sleep'?bump(sincePet,.09,.66,2.3):0;
    n.peek=peek;
    n.eyes=Math.min(1,eyes-.53*peek);
    const target=phase==='tuck'?motion.loaf:phase==='wake'?1-ease(elapsed,1.08,1.58):1;
    n.weight+=(target-n.weight)*(1-Math.exp(-dt*12));
    const flick=t=>bump(t,0,.1,.24)+.44*bump(t,.25,.334,.51);
    if(phase==='sleep'&&elapsed>nextEar+.55){
       nextEar=elapsed+3.7+random()*4.3;earSide*=-1;
    }
    n.twitch=earSide*Math.max(.48*flick(sincePet),
       phase==='sleep'&&sincePet>2.4?.38*flick(elapsed-nextEar):0);
    if(phase==='wake'&&motion.settled&&elapsed>=1.64)cancel();
 }
 return n;
}

// The authored animation is a rigid-floor clip. After stepping it, measure
// the transfer of weight between the wrists before adding blanket compliance.
// Right paw uses index 0 (negative X in bind space), left paw uses index 1.
function createKnead(T,motion){
 const pads=['R','L'].map(side=>motion.index['paw.'+side]);
 const marks=pads.map(()=>new T.Vector4()); // centre XZ, depression, rate
 const armed=[true,true],splay=new T.Vector2();
 const k={marks,splay,beats:0,effort:0,eyes:0,purr:0,trust:0,active:false,step,
    get requested(){return motion.goal==='knead';}};
 const ease=(x,a,b)=>{const v=Math.max(0,Math.min(1,(x-a)/(b-a)));return v*v*(3-2*v);};
 const rise=(p,a,b,c)=>ease(p,a,b)*(1-ease(p,b,c));
 const height=i=>motion.world[pads[i]].elements[13]-.154;
 function shift(j,dy){
   motion.world[j].elements[13]+=dy;
   motion.palette[j].elements[13]+=dy;
 }
 function step(dt,kind=false){
   const playing=motion.action==='knead';
   const p=playing?motion.progress:0;
   const w=playing?motion.strength:0;
   const old=k.active;
   k.effort=w*ease(p,0,.107)*(1-ease(p,.865,1));
   k.beats=0;
   k.trust+=((kind&&playing?1:0)-k.trust)*(1-Math.exp(-dt*(kind?2.46:1.08)));
   const h0=height(0),h1=height(1);
   let peak=0;
   for(let i=0;i<2;i++){
     const j=pads[i],m=motion.world[j].elements,mark=marks[i];
     const h=i?h1:h0,other=i?h0:h1;
     const supported=1-ease(h,.003,.051);
     const load=w*supported*ease(other,.012,.269);
     peak=Math.max(peak,load);
     // Leave the returning pile where the paw landed. Moving a lifted paw
     // must never drag a depression across the fabric.
     if(load>0){
       mark.x=m[12];mark.y=m[14]+.014;
     }
     const before=mark.z;
     mark.z+=(load-before)*(1-Math.exp(-dt*(load>before?24:10.4)));
     if(mark.z<.0005)mark.z=0;
     mark.w=(mark.z-before)/Math.max(dt,.00001);
     if(armed[i]&&load>.34&&k.requested){
       armed[i]=false;k.beats|=1<<i;
     }
     if(load<.07)armed[i]=true;
     const push=mark.z*supported*w;
     if(push){
        shift(j,-.097*push);
        shift(j-1,-.045*push);
     }
     splay.setComponent(i,push-.49*w*ease(h,.024,.253));
   }
   k.active=playing||marks[0].z+marks[1].z>0;
   if(!k.active&&!old)k.trust=0;
   const bliss=rise(p,.267,.456,.615)+.83*rise(p,.617,.726,.846);
   k.eyes=k.effort*((.297+.139*peak)*(1-.885*ease(p,.78,.922))+.72*bliss+.46*k.trust);
   k.purr=k.effort*(.29+.45*ease(p,.08,.58)+.12*peak+.24*k.trust);
   k.purr=Math.min(1,k.purr);
 }
 return k;
}

// The front toes in surface.py have four centres separated by 11.36 mm.
// Fan the tips apart on contact, then draw them back together on lift.
// Keep the bind-space formula identical in the ray mesh and the fur shader.
function flexToes(xyz,ids,splay){
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 for(const i of ids){
    const j=i*3,x=xyz[j],y=xyz[j+1],z=xyz[j+2];
    const dx=x-(x<0?-.33:.33),front=z-(x<0?1.719:1.529);
    const weight=(x<0?splay.x:splay.y)*smooth((front+.063)/.24)*(1-smooth((y-.14)/.195));
    const spread=.216*dx+.007*Math.sin(27.65*dx);
    xyz[j]+=weight*spread;
    xyz[j+1]-=.156*weight*y;
    xyz[j+2]+=weight*(.034-.41*dx*dx);
 }
}

// The same displacement is evaluated on the blanket grid and shadow meshes.
// The centre sinks under the pad, bunching the pile at the outside of each toe.
const blanketSurface=`
 uniform vec4 dents[2],pads[4];
 float dent(vec2 p,vec4 foot){
    vec2 q=(p-foot.xy)/vec2(.307,.354);
    float r=length(q)+.054*sin(q.x*6.+3.*q.y)*sin(4.2*q.y);
    if(r>2.45||foot.z<=0.)return 0.;
    float edge=1.-smoothstep(1.76,2.45,r);
    float soft=1.-smoothstep(.37,1.49,r);
    float rim=exp(-7.1*(r-1.41)*(r-1.41));
    float folds=.66+.25*cos(9.*q.x+2.1*q.y)+.16*sin(8.7*q.y-1.92*q.x);
    return foot.z*edge*(-.097*soft+.027*rim*folds);
 }
 float blanketY(vec2 p){
    float y=dent(p,dents[0])+dent(p,dents[1]);
    for(int i=0;i<4;i++)if(pads[i].z>.0)y+=dent(p,pads[i]);
    return y;
 }
`;

// A world-space patch shares the unpressed backdrop's texture coordinates.
// Its silhouette, self-occlusion and contact with the pads use the depth buffer.
function makeBlanket(T,scene,roomParams,roomShader,wide=false){
 const material=new T.ShaderMaterial({
    uniforms:roomParams,side:T.DoubleSide,
    vertexShader:blanketSurface+`
      varying vec2 st;
      varying vec3 fabric;
      void main(){
         vec3 p=vec3(position.x,0.,${wide?'0.':'2.56'}-position.y);
         vec4 base=projectionMatrix*modelViewMatrix*vec4(p,1.);
         st=vec2(.5+.5*base.x,.5-.5*base.y);
         p.y=blanketY(p.xz);
         fabric=p;
         gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:roomShader+`
      varying vec3 fabric;
      void main(){
         vec3 normal=normalize(cross(dFdx(fabric),dFdy(fabric)));
         if(normal.y<0.)normal=-normal;
         float slope=dot(normal,vec3(-.56,0.,-.32));
         float shade=clamp(1.+slope*.72+min(0.,fabric.y)*1.87,.48,1.29);
         vec4 room=roomColor(st);
         gl_FragColor=vec4(room.rgb*shade,room.a);
      }`
 });
 const patch=new T.Mesh(wide?new T.PlaneGeometry(4.5,8.,72,128):new T.PlaneGeometry(3.,2.46,144,120),material);
 if(!wide)patch.add(makePile(T,roomParams,roomShader));
 patch.frustumCulled=false;patch.renderOrder=-5;patch.visible=false;scene.add(patch);
 return patch;
}

// Short tufts on the points where the front paws can land. Their roots
// stay on the fabric in world space as the camera moves and the pile bends.
function makePile(T,params,roomShader){
 const geo=new T.InstancedBufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute([
   -1,0,0,1,0,0,-.67,.62,0,.67,.62,0,0,1,0
 ],3));
 geo.setIndex([0,1,2,2,1,3,2,3,4]);
 let seed=7981;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const count=innerWidth<650?28000:63000;
 const roots=new Float32Array(4*count);
 for(let i=0;i<count;i++){
   const a=rand()*2*Math.PI,r=Math.sqrt(rand());
   roots[4*i]=1.413*r*Math.cos(a);roots[4*i+1]=2.705+1.074*r*Math.sin(a);
   roots[4*i+2]=rand();roots[4*i+3]=rand();
 }
 geo.setAttribute('yarn',new T.InstancedBufferAttribute(roots,4));
 geo.instanceCount=count;
 const mat=new T.ShaderMaterial({
   uniforms:params,side:T.DoubleSide,
   vertexShader:blanketSurface+`
     uniform float loft;
     uniform vec3 padCenters[2];
     attribute vec4 yarn;
     varying vec2 st;
     varying float light;
     float cover(vec2 p,vec3 pad){
        vec2 q=(p-pad.xy)/vec2(.354,.441);
        return exp(-1.39*dot(q,q)-max(0.,pad.z)*6.);
     }
     void main(){
        vec2 p=yarn.xy;
        float depth=blanketY(p);
        float shade=cover(p,padCenters[0])+cover(p,padCenters[1]);
        float fringe=1.-smoothstep(.406,.996,length((p-vec2(0.,2.705))/vec2(1.413,1.074))+.16*(yarn.w-.5));
        float clump=sin(52.*p.x+6.*sin(22.*p.y))+cos(41.*p.y+13.*p.x);
        float width=(.0018+.0041*yarn.z)*fringe*loft;
        float height=(.014+.031*yarn.w+.003*clump)*fringe*loft*(1.-.87*shade);
        float t=position.y;
        vec2 curve=vec2(.21*clump+.49*sin(157.*yarn.z),.43*cos(146.*yarn.w));
        vec4 ref=projectionMatrix*modelViewMatrix*vec4(p.x,0.,p.y,1.);
        st=vec2(.5+.5*ref.x,.5-.5*ref.y);
        p+=curve*height*t*t;
        vec4 v=modelViewMatrix*vec4(p.x,depth-.004+t*height,p.y,1.);
        v.x+=position.x*width;
        light=(.832+.188*t+.126*yarn.z+.027*clump-.038*position.x)
             *max(.58,(1.-.54*shade)+min(.021,depth)*1.89);
        gl_Position=projectionMatrix*v;
     }`,
   fragmentShader:roomShader+`
     varying float light;
     void main(){
        vec4 room=roomColor(st);
        gl_FragColor=vec4(room.rgb*light,room.a);
     }`
 });
 const pile=new T.Mesh(geo,mat);
 pile.frustumCulled=false;pile.renderOrder=-4;
 return pile;
}

// The lure, both paw targets and the catch test use decimetres in world space.
// Neither the screen size nor time spent inside a button determines a catch.
function createHunt(T,m){
 const vec=(...a)=>new T.Vector3(...a);
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const ease=(x,a,b)=>{const k=clamp((x-a)/(b-a),0,1);return k*k*(3-2*k);};
 const range=x=>-.11*x*x+4.045;
 const target=vec(),pom=vec(),velocity=vec(),sight=vec(),locked=vec(),grip=vec();
 const lastGap=vec(),gap=vec(),sweep=vec(),head=vec();
 const pivot=new T.Matrix4(),a=vec(),b=vec(),tug=vec(),give=vec();
 const ids=['paw.R','paw.L'].map(n=>m.index[n]);
 const h={active:false,phase:'',target,pom,velocity,locked,grip,stage:0,roll:0,
    jump:0,eyes:0,turn:0,pitch:0,hit:false,tries:0,catches:0,sound:0,
    gazeX:0,gazeY:0,tug,progress:0,flutter:0,auto:false,timer:0,aiming:false,
    start,end,aim,step,toggle,range};
 let age=0,waiting=0,wind=false,latched=false,returning=false;
 let previous=0,catchAt=0,autoTime=0,autoShot=0,tail=0;
 function phase(s){h.phase=s;age=0;}
 function start(){
    m.request('down');h.active=true;phase('enter');
    h.auto=h.hit=h.aiming=wind=latched=returning=false;
    h.catches=h.tries=h.timer=waiting=previous=autoTime=autoShot=tail=0;
    tug.set(0,0,0);give.set(0,0,0);
    target.set(-.71,1.64,range(-.71));pom.copy(target);sight.copy(pom);velocity.set(0,0,0);
    h.turn=h.pitch=h.gazeX=h.gazeY=h.jump=h.roll=h.eyes=h.progress=h.flutter=0;
 }
 function end(){
    if(!h.active)return;
    h.active=h.auto=h.aiming=false;
    phase('');h.sound=0;m.request('down');
 }
 function aim(x,y,manual=true){
    if(!h.active)return;
    if(manual)h.auto=false;
    x=clamp(x,-1.96,1.96);y=clamp(y,.34,3.2);
    if(Math.hypot(x-target.x,y-target.y)>.032)waiting=0;
    if(manual&&h.phase==='roll'){
       give.x+=.042*(x-target.x);give.y+=.173*(y-target.y);
       give.z-=.146*(x-target.x);
       give.clampLength(0,.308);
    }
    target.set(x,y,range(x));
    if((!h.hit||returning)&&(!h.auto||h.phase==='watch'))h.aiming=true;
 }
 function toggle(){
    if(!h.active)return;
    h.auto=!h.auto;autoTime=0;autoShot=0;
    if(!h.auto&&h.phase==='watch'){waiting=0;h.aiming=false;}
 }
 function demonstrate(dt){
    if(!h.auto)return;
    if(h.phase==='watch'){
       autoTime+=dt;
       // Deliberate movement keeps the cat watching the toy.
       const side=autoShot%2?1:-1;
       if(autoTime<1.27){
          const u=autoTime/1.27;
          aim(side*1.16*Math.sin(u*6.65-.79),1.04+.56*Math.sin(3.7*u+.4),false);
       }else aim(-side*.359,.805,false);
    }else if(h.phase==='leap'&&autoShot%3===0){
       // Whisk it just out of reach on the first demonstration.
       aim(-1.63,2.76,false);
    }
 }
 function fire(){
    phase('wind');waiting=0;h.hit=false;h.aiming=false;
    wind=true;latched=false;previous=0;
    m.request('pounce');
 }
 function reset(){
    phase('reset');wind=false;h.aiming=false;
    autoTime=0;if(h.auto)autoShot++;
    returning=true;
 }
 // Each joint is rotated around the same hind support line. The shoulder
 // leads the elbow, and the pads stay planted until each wrist actually lifts.
 function steer(u){
    const follow=ease(u,.325,.488)*(1-ease(u,.592,.92));
    const weight=m.strength;
    const yaw=clamp(Math.asin(locked.x/4.48),-.476,.476);
    const high=(clamp(locked.y,.49,1.95)-.783)*ease(u,.34,.481)*(1-ease(u,.537,.656));
    const stretch=ease(u,.24,.493)*(1-ease(u,.611,.942));
    function displace(j,side,up){
       const az=yaw*side*weight;
       pivot.makeRotationY(az);
       pivot.elements[12]=.49*Math.sin(az);
       pivot.elements[13]=high*up*weight;
       pivot.elements[14]=.49*(Math.cos(az)-1);
       m.world[j].premultiply(pivot);
       m.palette[j].premultiply(pivot);
    }
    displace(m.index.waist,.16*stretch,.026);
    displace(m.index.ribs,.37*stretch,.073);
    displace(m.index.chest,.615*stretch,.17);
    displace(m.index.neck,.73*stretch,.22);
    displace(m.index.head,.785*stretch,.24);
    for(const s of ['L','R']){
       displace(m.index['scapula.'+s],.61*stretch,.133);
       displace(m.index['upper_arm.'+s],.56*stretch+.165*follow,.28);
       displace(m.index['forearm.'+s],.828*follow,.745);
       displace(m.index['paw.'+s],follow,1);
    }
 }
 function palms(){
    a.setFromMatrixPosition(m.world[ids[0]]);
    b.setFromMatrixPosition(m.world[ids[1]]);
    grip.lerpVectors(a,b,.5);
    grip.z+=.082*(1-h.roll);grip.x+=.117*h.roll;
    grip.y=Math.max(.223,grip.y+.018);
 }
 // Intersect the relative motion of the pom and the moving cradle during
 // the closing part of the leap. Sweep between samples even at low fps.
 function test(u){
    gap.subVectors(pom,grip);
    const lo=.475,hi=.584;
    if(u>=lo&&previous<=hi&&!latched){
       const span=Math.max(.00001,u-previous);
       sweep.subVectors(gap,lastGap);
       const v=clamp(-lastGap.dot(sweep)/Math.max(1e-8,sweep.lengthSq()),
                    clamp((lo-previous)/span,0,1),clamp((hi-previous)/span,0,1));
       const q=a.copy(lastGap).addScaledVector(sweep,v);
       if(q.lengthSq()<.382**2){
          h.hit=true;h.catches++;catchAt=u;latched=true;h.sound|=2;
          phase('caught');
       }else if(u>=hi){
          latched=true;phase('miss');
       }
    }
    lastGap.copy(gap);previous=u;
 }
 function tether(dt){
    // Damped spring with bounded substeps, including the first frame after
    // a dropped frame. A dangling pom cannot go through the floor.
    let remaining=dt;
    while(remaining>1e-7){
       const step=Math.min(remaining,1/120);remaining-=step;
       velocity.addScaledVector(a.subVectors(target,pom),step*251);
       velocity.multiplyScalar(Math.exp(-step*19));
       velocity.clampLength(0,16);
       pom.addScaledVector(velocity,step);
       if(pom.y<.239){pom.y=.239;velocity.y=Math.abs(velocity.y)*.23;}
    }
 }
 function step(dt){
    h.sound=0;h.stage+=((h.active?1:0)-h.stage)*(1-Math.exp(-dt*5.4));
    if(!h.active){
       // Keep the sideways reach aligned with the fading pounce on exit.
       if(m.action==='pounce'&&m.strength>0)steer(m.progress);
       if(h.stage<.0001)h.stage=0;
       h.roll*=Math.exp(-dt*7);return;
    }
    h.timer+=dt;age+=dt;
    if(h.phase==='enter'&&m.goal==='down'&&m.settled)phase('watch');
    if(h.phase==='reset'&&age>.64){phase('watch');returning=false;h.hit=false;}
    demonstrate(dt);
    if(!h.hit||returning)tether(dt);
    const attack=m.action==='pounce',kicking=m.action==='kick',u=m.progress;
    h.roll=kicking?ease(u,.0,.275)*(1-ease(u,.735,.995)):0;
    h.jump=attack?ease(u,.319,.468)*(1-ease(u,.566,.926)):0;
    if(h.phase==='watch'){
       if(h.aiming&&(!h.auto||autoTime>1.26)&&velocity.length()<1.51&&pom.y<2.31)waiting+=dt;
       else waiting=0;
       if(waiting>=.29)fire();
    }
    if(attack&&m.goal==='pounce'){
       if(wind&&u<.334)locked.copy(pom);
       if(u>=.334&&wind){
          wind=false;phase('leap');h.tries++;h.sound|=1;
       }
       const prior=previous;
       steer(u);palms();test(u);
       if(h.hit){
          const gripAmount=ease(u,catchAt,catchAt+.059);
          pom.lerp(grip,gripAmount);velocity.set(0,0,0);
       }
       if(u>=.66&&prior<.66)h.sound|=4;
    }else if(h.phase==='caught'&&m.settled){
       m.request('kick');phase('roll');tail=0;
    }else if(h.phase==='miss'&&m.settled){
       reset();
    }else if(kicking&&m.goal==='kick'){
       // A tug during the roll is resisted by the two forearms together.
       // Move the binding, skin and toy together, then gradually give back.
       give.multiplyScalar(Math.exp(-dt*3.5));
       tug.lerp(give,1-Math.exp(-dt*18));
       for(const j of ids)for(let n=0;n<3;n++){
          const delta=sweep.copy(tug).multiplyScalar(h.roll*(n===0?1:n===1?.58:.185));
          for(const a of [m.world[j-n],m.palette[j-n]]){
             a.elements[12]+=delta.x;a.elements[13]+=delta.y;a.elements[14]+=delta.z;
          }
       }
       palms();pom.copy(grip);
       const kickTimes=[.328,.462,.659];
       if(tail<3&&u>=kickTimes[tail]){h.sound|=8;tail++;}
       if(u>.79&&h.phase==='roll')phase('loose');
    }else if(h.phase==='loose'&&m.settled){
       velocity.set(-1.9,3.1,1.8);
       target.set(-.854,1.46,range(-.854));reset();
    }
    h.progress=attack||kicking?u:0;
    h.flutter+=(Math.min(1,velocity.length()*.148)-h.flutter)*(1-Math.exp(-dt*12));
    h.eyes=h.hit?(.038+.163*h.roll+.302*ease(u,.74,.975)*Number(kicking)):0;
    sight.lerp(pom,1-Math.exp(-dt*12));
    head.setFromMatrixPosition(m.world[m.index.head]);
    const dist=Math.max(.749,sight.z-head.z);
    const turn=clamp(Math.atan2(sight.x-head.x,dist),-1,1);
    const tilt=clamp(Math.atan2(head.y-sight.y,dist),-.66,.62);
    const free=(1-h.roll)*(1-.59*h.jump);
    h.turn+=(turn*.731*free+.104*h.roll-h.turn)*(1-Math.exp(-dt*10));
    h.pitch+=(tilt*(.566+.063*h.jump)*(1.-h.roll)+.18*h.roll-h.pitch)*(1-Math.exp(-dt*10));
    h.gazeX=clamp(1.32*(turn-h.turn*.55),-1,1)*free;
    h.gazeY=clamp(1.48*tilt,-.95,.95)*(1.-.84*h.roll)+(.321-1.74*tug.y)*h.roll;
 }
 return h;
}

// A lure made from curved vanes, a wool pom, a brass jingle and two cords.
// The vane shafts are 3D arcs. Individual barbs sweep back and taper to tips.
function makeFeather(T,scene,shadow){
 const vec=(...a)=>new T.Vector3(...a);
 const root=new T.Group(),toy=new T.Group(),fan=new T.Group();
 root.add(toy);toy.add(fan);scene.add(root);
 let seed=512;
 const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 const circle=2*Math.PI;
 const diffuse=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    vertexShader:`
     varying vec3 tint,n;
     void main(){
       tint=color;n=normalMatrix*normal;
       vec4 point=modelMatrix*vec4(position,1.);
       // Let the fine ends of individual barbs bend along the rug instead
       // of extending beneath it when the lure is pulled downwards.
       if(point.y<.08){
          float depth=.08-point.y;
          point.z+=.67*depth;point.x-=.3*depth;
          point.y=.019+.061*exp(-depth*13.);
       }
       gl_Position=projectionMatrix*viewMatrix*point;
     }`,
    fragmentShader:`
     varying vec3 tint,n;
     void main(){
       vec3 N=normalize(n);
       if(N.z<0.)N=-N;
       float lit=dot(normalize(vec3(-.55,.68,.45)),N);
       float grazing=pow(max(0.,1.-abs(N.z)),2.5);
       vec3 rgb=tint*(.89+.27*lit)+vec3(1.,.88,.71)*(.139*grazing+.025);
       gl_FragColor=vec4(rgb,1.);
     }`
 });
 function surface(g,base,metal=false){
    const mat=new T.ShaderMaterial({
      uniforms:{base:{value:vec(...base)},brass:{value:metal?1:0}},
      vertexShader:`
       varying vec3 n;varying vec2 tex;
       void main(){tex=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
       varying vec3 n;varying vec2 tex;uniform vec3 base;uniform float brass;
       void main(){
         vec3 N=normalize(n);
         float light=dot(N,normalize(vec3(-.49,.79,.38)));
         vec3 r=reflect(vec3(0.,0.,-1.),N);
         float shine=pow(max(0.,dot(N,normalize(vec3(-.33,.46,.85)))),36.);
         float floorBounce=.19*max(0.,-r.y);
         float fleck=.5+.5*sin(213.*tex.y+8.*sin(43.*tex.x));
         vec3 dyed=base*(.84+.29*light+.059*fleck)+shine*.12;
         vec3 gold=base*(.44+floorBounce+.41*(.5+.5*r.y)+.3*smoothstep(-.19,.07,r.y));
         gold+=vec3(1.,.89,.64)*(.25*pow(1.-abs(N.z),2.)+shine*.8);
         gl_FragColor=vec4(mix(dyed,gold,brass),1.);
       }`
    });
    return new T.Mesh(g,mat);
 }
 function mesh(points,tints,indices){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    return new T.Mesh(geo,diffuse);
 }
 function feather(length,width,bend,base,tip,bars){
    const P=[],C=[],I=[];
    const axis=(t,x=0)=>vec(bend*t*t+x,-t*length,.111*Math.sin(4.15*t)+x*x*.85+.247*x*t);
    const put=(pt,tint,power=1)=>{
       P.push(pt.x,pt.y,pt.z);C.push(tint.x*power,tint.y*power,tint.z*power);
    };
    const edge=(t,s)=>{
       const w=Math.sin(t*Math.PI)**.594*(1.-.33*t)*width*(s<0?.91:1.1);
       return w*s;
    };
    const strip=(i,j)=>I.push(i,i+1,j+1,i,j+1,j);
    const cream=vec(.987,.896,.684);
    const tones=(t,side)=>{
       const c=base.clone().lerp(tip,T.MathUtils.smoothstep(t,.18,.972));
       if(bars){
          const t0=t+.034*side;
          const band=T.MathUtils.smoothstep(Math.sin(t0*29.+.9),.04,.77);
          if(t0>.478&&t0<.93)c.lerp(cream,.84*band);
       }
       return c;
    };
    for(const s of [-1,1]){
       for(let i=0;i<=80;i++){
          const t=i/80,a=Math.min(t+.073*Math.sin(t*Math.PI),1);
          put(axis(t),tones(t,0),.77);put(axis(a,edge(t,s)*.806),tones(t,s),.827);
          if(i)strip(P.length/3-4,P.length/3-2);
       }
       const count=153;
       for(let i=0;i<count;i++){
          const t=(i+.1)/count,r=random();
          const swing=.083*Math.sin(t*Math.PI)**.75;
          let extent=edge(t,s)*(.918+.12*r);
          if(i%37===7||i%41===0)extent*=.69;
          const size=(.61+.52*random())/count,light=.818+.222*random();
          let j=P.length/3;
          for(let n=0;n<5;n++){
             const k=n/4,tip=t+swing*(k*.38+k*k*.62);
             const thick=size*(1.-.89*k*k);
             const tint=tones(t,s*k);
             for(let sign of [-1,1]){
                const point=axis(tip+sign*thick,k*extent);
                point.z+=.006+.012*r+.011*Math.sin(k*3.1);
                put(point,tint,light+.137*k-.062*sign);
             }
             if(n)strip(j+2*n-2,j+2*n);
          }
       }
    }
    for(let i=0;i<=52;i++){
       const t=i/52;
       for(const side of [-1,1]){
         const p=axis(t,side*.012*(1.-.85*t));p.z+=.035;
         put(p,cream,.84-.12*side);
       }
       if(i)strip(P.length/3-4,P.length/3-2);
    }
    return mesh(P,C,I);
 }
 const vanes=[
   [1.22,.176,-.165,vec(.022,.255,.29),vec(.113,.82,.76),true,-.48,-.14,-.076],
   [1.073,.177,.157,vec(.754,.244,.119),vec(.99,.542,.225),false,.53,.21,-.044],
   [1.01,.142,-.121,vec(.8,.602,.429),vec(1,.951,.843),true,.278,-.34,.009],
   [.984,.168,.178,vec(.026,.21,.252),vec(.09,.654,.637),false,-.227,.22,.057],
   [.74,.117,-.022,vec(.89,.606,.282),vec(.991,.934,.785),true,.186,.11,.117]
 ].map(([len,w,c,a,b,bar,angle,twist,z])=>{
    const f=feather(len,w,c,a,b,bar);f.position.set(0,-.026,z);
    f.rotation.order='ZXY';fan.add(f);return {f,angle,twist};
 });
 const gold=[1.,.685,.204];
 const pom=surface(new T.SphereGeometry(.164,36,24),[.803,.175,.137]);
 toy.add(pom);
 const P=[],C=[],I=[];
 for(let i=0;i<3900;i++){
    const a=random()*circle,b=Math.acos(2*random()-1);
    const n=vec(Math.cos(a)*Math.sin(b),Math.sin(a)*Math.sin(b),Math.cos(b));
    const tang=vec(-Math.sin(a),Math.cos(a),0);
    const tone=random(),start=P.length/3;
    for(const [t,r] of [[-.007,.152],[.007,.152],[.001,.17+random()*.038]]){
       const v=n.clone().multiplyScalar(r).addScaledVector(tang,t);
       v.toArray(P,P.length);C.push(.696+.266*tone,.107+.136*tone,.088+.125*tone);
    }
    I.push(start,start+1,start+2);
 }
 toy.add(mesh(P,C,I));
 const jingle=new T.Group();toy.add(jingle);
 jingle.position.set(.146,.094,.078);
 const bell=surface(new T.SphereGeometry(.11,32,22),gold,true);
 const rim=surface(new T.TorusGeometry(.11,.009,9,32),gold,true);
 rim.rotation.x=Math.PI*.5;
 jingle.add(bell,rim);
 for(let side of [-1,1]){
    const hole=surface(new T.SphereGeometry(.021,12,9),[.146,.071,.031]);
    hole.position.set(.046*side,-.036,.092);jingle.add(hole);
 }
 const keyhole=surface(new T.BoxGeometry(.088,.013,.006),[.218,.089,.023]);
 keyhole.position.set(0,-.036,.102);jingle.add(keyhole);
 const loop=surface(new T.TorusGeometry(.062,.013,10,36),gold,true);
 loop.position.set(0,.187,.0);toy.add(loop);
 function tube(segments,r0,r1,tint){
    const g=new T.CylinderGeometry(r0,r1,1,9,segments,true);
    const v=g.attributes.position,normal=g.attributes.normal;
    const item=surface(g,tint);item.frustumCulled=false;root.add(item);
    const v1=vec(),v2=vec(),t=vec(),cross=vec(),n=vec(),front=vec(0,0,1);
    return curve=>{
       for(let i=0;i<=segments;i++){
          const u=i/segments;
          curve.getPoint(u,v1);curve.getTangent(u,t);
          cross.crossVectors(t,front).normalize();n.crossVectors(t,cross);
          for(let j=0;j<=9;j++){
             const a=circle*j/9,k=10*i+j;
             v2.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(cross,Math.sin(a));
             normal.setXYZ(k,v2.x,v2.y,v2.z);
             v2.multiplyScalar(r0+(r1-r0)*u).add(v1);v.setXYZ(k,v2.x,v2.y,v2.z);
          }
       }
       v.needsUpdate=normal.needsUpdate=true;
    };
 }
 const wand=tube(19,.049,.026,[.403,.194,.102]);
 const string=tube(37,.010,.009,[.46,.165,.09]);
 const tip=surface(new T.SphereGeometry(.047,16,12),gold,true);root.add(tip);
 const stickPath=new T.QuadraticBezierCurve3(vec(),vec(),vec());
 const cord=new T.CubicBezierCurve3(vec(),vec(),vec(),vec());
 const under=shadow(0,0,.91,1.23,.32);
 const offset=vec(),want=vec(),bias=vec(),up=vec(0,1,0),v=vec();
 const base=new T.Quaternion(),rot=new T.Quaternion();
 const yAxis=vec(0,-1,0),force=vec(),dest=vec();
 let bank=0,tug=0;
 root.visible=under.visible=false;
 function draw(h,eye,across,dir,dt){
    root.visible=under.visible=h.active&&h.stage>.018;
    if(!root.visible)return;
    const t=h.timer,p=h.pom,g=h.roll,pull=h.hit&&h.phase!=='reset';
    const low=1-T.MathUtils.smoothstep(p.y,.25,1.34);
    toy.position.copy(p);toy.scale.setScalar(.86+.14*h.stage);
    under.position.set(p.x,.005,p.z);under.scale.setScalar(1+p.y*.52);
    under.material.uniforms.amount.value=.393*Math.exp(-1.39*p.y);
    const q=1-Math.exp(-dt*12.8);
    force.lerp(h.velocity,q);
    bias.copy(across).multiplyScalar(-.424-.29*Math.sin(3.27*t));
    want.set(0,-1.,0.).add(bias).addScaledVector(force,-.14);
    want.y=Math.min(-.27,want.y);want.normalize();
    dest.copy(across).multiplyScalar(-1).addScaledVector(dir,.28);dest.y=-.028;
    want.lerp(dest.normalize(),low);
    if(pull)want.lerp(v.set(.314,.053,-1.).normalize(),g);
    want.normalize();
    if(t<dt*1.1)offset.copy(want);
    offset.lerp(want,q).normalize();
    offset.y=Math.max(-Math.max(0.,p.y-.189)/1.25,offset.y);
    offset.normalize();
    base.copy(eye.quaternion);
    // Begin in camera space, then turn each shaft into the local air flow.
    v.copy(yAxis).applyQuaternion(base);
    rot.setFromUnitVectors(v,offset);
    fan.quaternion.multiplyQuaternions(rot,base);
    const flap=.059+.214*h.flutter+.063*g;
    bank+=(h.flutter-bank)*(1-Math.exp(-dt*8));
    for(let i=0;i<vanes.length;i++){
       const {f,angle,twist}=vanes[i];
       f.rotation.z=angle*(1.-.33*bank)+flap*Math.sin(t*9.+i*1.72);
       f.rotation.x=twist+.122*Math.sin(5*t+i*2.7);
       f.rotation.y=.261*Math.sin(7.6*t+i)+.36*g;
    }
    pom.quaternion.copy(eye.quaternion);
    loop.quaternion.copy(eye.quaternion);
    jingle.quaternion.copy(eye.quaternion);
    jingle.rotateZ(.21*Math.sin(9*t)+.18*bank);
    jingle.position.copy(across).multiplyScalar(.167).addScaledVector(dir,.096);
    jingle.position.y+=.081+.036*Math.sin(8*t);
    const w=eye.right-eye.left,span=eye.top-eye.bottom;
    const place=(out,x,y,z)=>out.set(x*w,eye.bottom+y*span,-20+z).applyQuaternion(eye.quaternion).add(eye.position);
    const u=clamp01(.32+.13*v.copy(p).sub(eye.position).dot(across)/w);
    const height=v.copy(p).sub(eye.position).dot(up);
    const lift=T.MathUtils.smoothstep((height-eye.bottom)/span,.566,.908);
    const short=innerHeight<530?1:0;
    const near=pull?(h.phase==='roll'?1:h.phase==='loose'?0:T.MathUtils.smoothstep(h.progress,.539,.827)):0;
    tug+=(near-tug)*(1.-Math.exp(-dt*8.6));
    place(stickPath.v0,-.589,.686-.121*short+.128*lift,3.26);
    place(stickPath.v1,-.467+.128*tug,.935-.135*short+.22*lift+.128*tug,3.48);
    place(stickPath.v2,-.5+u*.82+.369*tug-.093*lift,.823+.025*Math.sin(t*2.81)+.235*lift-.085*short,3.12);
    stickPath.v2.addScaledVector(across,.079*force.x-h.tug.z*2.4);tip.position.copy(stickPath.v2);
    wand(stickPath);
    cord.v0.copy(tip.position);
    cord.v3.copy(p).addScaledVector(up,.243);
    const slack=.34+.076*Math.sin(4.1*t);
    cord.v1.lerpVectors(cord.v0,cord.v3,.314).addScaledVector(across,.242+.731*tug).addScaledVector(up,-slack);
    cord.v2.lerpVectors(cord.v0,cord.v3,.771).addScaledVector(up,-slack*.6).addScaledVector(force,-.05);
    // The almost frontal portrait camera sees the cord over the eyes
    // during a leap. Bow the slack to the wand side and clear the muzzle.
    const front=1-T.MathUtils.smoothstep(eye.aspect,.52,1.12);
    const bow=front*h.jump;
    cord.v1.addScaledVector(across,-.71*bow);
    cord.v2.addScaledVector(across,-1.54*bow).addScaledVector(dir,.58*bow);
    string(cord);
 }
 function clamp01(x){return Math.max(.178,Math.min(.503,x));}
 return draw;
}

// Feed in world space, after blending to the prone clip. The palate,
// tongue and the face are carried by the same corrected head matrix.
function createMeal(T,m){
 const V=()=>new T.Vector3(),R=new T.Matrix4(),offset=V(),origin=V(),dest=V();
 const {head,neck,chest,ribs}=m.index;
 const foods={kibble:[6,.66],water:[13,.278],treat:[8,.454]};
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
 function smooth(x){x=clamp(x);return x*x*(3-2*x);}
 const s={active:false,phase:'',kind:'',weight:0,stage:0,lick:0,open:0,bite:0,
    sound:'',elapsed:0,remaining:1,tip:V(),goal:V(),wave:10,blink:0,swallow:0,
    yaw:0,tilt:0,focus:0,pointer:null,desired:V(),scent:0,
    begin,end,step,point,apply,select};
 let time=0,age=0,last=-1,offer=0,finishing=false;
 const anchor=V(),aim=V();
 function phase(next){s.phase=next;age=0;}
 function begin(kind){
    m.request('down');s.active=true;s.pointer=null;s.weight=0;
    s.goal.set(0,1.242,3.407);s.desired.copy(s.goal);
    select(kind);
 }
 function select(kind){
    if(!s.active||!foods[kind])return;
    // A change of dish goes through the head-up pose.
    if(s.weight>.025){s.next=kind;phase('switch');return;}
    s.next='';s.kind=kind;phase('ready');time=0;last=-1;offer=0;finishing=false;
    s.bite=s.elapsed=s.open=s.lick=s.scent=0;s.wave=10;s.remaining=1;s.sound='';
    s.goal.set(0,1.242,3.407);s.desired.copy(s.goal);
 }
 function end(){
    s.active=false;s.next='';s.pointer=null;s.sound='';s.phase='';
    s.elapsed=s.lick=s.open=s.blink=s.scent=s.swallow=0;
 }
 function point(x,y){
    if(!s.active||s.kind!=='treat')return;
    s.desired.set(clamp(x,-.51,.51),clamp(y,.86,1.537),3.407);
 }
 function step(dt){
    s.sound='';s.wave+=dt;
    s.stage+=((s.active?1:0)-s.stage)*(1-Math.exp(-dt*6));
    if(!s.active){
       s.weight*=Math.exp(-dt*13);
       if(s.stage<.0001)s.stage=0;
       if(s.weight<.0001)s.weight=0;
       return;
    }
    const [count,period]=foods[s.kind];
    s.elapsed+=dt;age+=dt;
    s.goal.lerp(s.desired,1-Math.exp(-dt*6.1));
    const water=s.kind==='water',treat=s.kind==='treat';
    if(!treat)s.goal.set(water?0:.078*Math.sin(time*2.1),water?.334:.294+.199*s.remaining,water?3.42:3.384);
    s.lick=s.open=s.blink=s.swallow=s.scent=0;
    if(s.phase==='switch'){
       s.weight*=Math.exp(-dt*10);
       offer=Math.max(0,offer-dt*4);
       if(s.weight<.025)select(s.next);
       return;
    }
    offer=clamp(offer+dt*2.3);
    if(s.phase==='ready'){
       if(m.settled&&m.goal==='down')phase('sniff');
    }else if(s.phase==='sniff'){
       s.weight=smooth(age/.94)*(.824+.069*Math.sin(age*15.2));
       s.scent=.72*smooth(age/.63)*Math.abs(Math.sin(8*age));
       if(age>=1.16)phase('taste');
    }else if(s.phase==='taste'){
       const previous=time;
       time+=dt/period;
       const u=time%1;
       const n=Math.floor(time);
       const wave=Math.sin(Math.PI*u)**2;
       s.lick=smooth((u-.145)/.318)*(1-smooth((u-.523)/.361))*(water||treat?1:.536);
       s.open=(water?.036:treat?.052:.13)*smooth((u-.016)/.39)*(1-smooth((u-.51)/.312));
       s.swallow=Math.exp(-(((u-.805)/.105)**2));
       s.blink=(treat?.223:water?.127:.157)*wave+.106*Math.sin(time*1.169)**4;
       s.weight=(.898+.102*wave)*(.901+.099*smooth(age/.21));
       if(water)s.weight+=.063*(1-wave)*smooth(age/.21);
       if(n<count&&n!==last&&time>=n+.48&&previous<n+.48){
          last=n;s.bite=n+1;s.wave=0;s.sound=s.kind;s.remaining=1-s.bite/count;
       }
       if(n>=count){phase('lift');finishing=true;}
    }else if(s.phase==='lift'){
       s.lick=Math.sin(Math.PI*clamp((age-.71)/.49))**2*.85;
       s.weight=.914*(1-smooth(age/.91));
       s.blink=.88*Math.sin(Math.PI*clamp(age/1.39))**2;
       s.swallow=Math.exp(-(((age-.48)/.16)**2));
       if(age>1.48)phase('done');
    }
    if(finishing)offer=clamp(offer-dt*.77);
 }
 Object.defineProperty(s,'offer',{get:()=>smooth(offer)});
 Object.defineProperty(s,'finished',{get:()=>s.phase==='done'&&age>1.77});
 function move(j,amount){
    const a=m.world[j].elements,b=m.palette[j].elements;
    a[12]+=amount*offset.x;b[12]+=amount*offset.x;
    a[13]+=amount*offset.y;b[13]+=amount*offset.y;
    a[14]+=amount*offset.z;b[14]+=amount*offset.z;
 }
 function apply(){
    if(s.weight<.0001)return;
    const treat=s.kind==='treat',w=s.weight;
    const pitch=(treat?.178+(1.242-s.goal.y)*.36:.563)*w;
    const yaw=(treat?s.goal.x*.68:.045*Math.sin(time*1.7))*w;
    const roll=(treat?-.12*s.goal.x:.037*Math.sin(1.82*time))*w;
    R.makeRotationFromEuler(turn.set(pitch,yaw,roll,'YXZ'));
    origin.setFromMatrixPosition(m.world[head]);
    // At the peak, solve for the head location which puts the tongue on
    // the water, food or paste. The neck follows, the planted paws stay still.
    tonguePoint(aim,s.kind==='water'?.036:treat?.052:.13,treat||s.kind==='water'?1:.536,s.kind==='water');
    aim.applyMatrix4(m.palette[head]).sub(origin).applyMatrix4(R);
    dest.copy(s.goal).sub(aim);
    offset.subVectors(dest,origin).multiplyScalar(w);
    offset.y+=.014*s.swallow;
    anchor.copy(origin).applyMatrix4(R);
    dest.copy(origin).add(offset).sub(anchor);
    R.setPosition(dest);
    m.world[head].premultiply(R);m.palette[head].premultiply(R);
    move(neck,.556);move(chest,.108);move(ribs,.027);
 }
 const turn=new T.Euler();
 return s;
}

// Same tip curve as the visible tongue. Water pulls the tip down first.
function tonguePoint(out,open,lick,water=false){
 return out.set(.007*lick,3.234-.427*Math.sin(.905*open)*(.954+.079*Math.sin(3.15))
    -.098*lick+.035*open-(water?.056*lick:0),2.918-.092*open+.161*lick);
}

// Wheel-thrown ceramic dish, individual biscuits, refracting water and
// a flexible foil tube. Meshes are shared by every feeding session.
function makeTable(T,scene,shadow,params){
 const vec=(...a)=>new T.Vector3(...a);
 const root=new T.Group(),bowl=new T.Group(),tube=new T.Group();
 scene.add(root);root.add(bowl,tube);
 const dishShadow=shadow(0,3.52,2.34,2.28,.48);
 const shared={wave:{value:0},left:{value:1},room:params.windowMap,sky:params.sky};
 function surface(group,g,c,mode=0){
    const mat=new T.ShaderMaterial({uniforms:{...shared,paint:{value:vec(...c)}},defines:{MODE:mode},
      side:T.DoubleSide,
      vertexShader:`
       varying vec3 N,P;
       varying vec2 st;
       void main(){
          st=uv;P=position;N=normalMatrix*normal;
          vec4 p=vec4(position,1.);
          #ifdef USE_INSTANCING
            p=instanceMatrix*p;
            N=normalMatrix*mat3(instanceMatrix)*normal;
          #endif
          gl_Position=projectionMatrix*modelViewMatrix*p;
       }`,
      fragmentShader:`
       varying vec3 N,P;
       varying vec2 st;
       uniform vec3 paint;
       uniform sampler2D room;
       uniform float wave,left;
       uniform vec3 sky;
       float grain(vec3 a){
         a=fract(a*.1031);
         a+=dot(a,a.yzx+33.33);
         return fract((a.x+a.y)*a.z);
       }
       void main(){
         vec3 n=normalize(N);
         if(n.z<0.)n=-n;
         vec3 key=normalize(vec3(-.68,.66,.42)),tint=paint;
         float sparkle=.38;
         float grit=grain(floor(P*174.));
         #if MODE == 1
           // Jade glaze with a cream inner lip and a fine copper stripe.
           float r=length(P.xz);
           float band=P.y+.0018*sin(st.x*88.);
           float interior=smoothstep(.16,.23,P.y)*(1.-smoothstep(.613,.647,r));
           tint=mix(tint,vec3(.986,.877,.711),max(interior,smoothstep(.361,.38,band)));
           tint=mix(tint,vec3(.84,.507,.232),1.-smoothstep(.004,.009,abs(band-.349)));
           tint*=.987+.037*grit+.026*sin(P.y*85.);
           tint*=mix(.68,1.,smoothstep(.006,.25,P.y));
         #elif MODE == 2
           sparkle=.048;
           tint*=.72+.39*grit+.162*grain(floor(P*42.));
         #elif MODE == 3
           vec2 q=st*2.-1.;
           float r=length(q);
           float ripple=cos((r-3.25*wave)*32.)*exp(-5.*abs(r-2.98*wave))*(1.-smoothstep(.0,.56,wave));
           vec3 mirror=texture2D(room,vec2(.49,.274)+q*vec2(.321,.21)+.084*q*ripple,2.).rgb;
           vec3 c=mix(vec3(.31,.623,.614),mirror,.43)+.155*ripple;
           c+=vec3(.53,.62,.64)*smoothstep(.87,.99,r);
           c+=.35*exp(-pow(abs(q.x-.16+q.y*.37+.035*ripple)*11.,2.))*(1.-r);
           gl_FragColor=vec4(c*mix(vec3(1.),vec3(.62,.73,.92),sky.y),1.);
           return;
         #elif MODE == 4
           // Crimped ends, pale label and two coloured stripes on the tube.
           float h=st.y;
           tint=mix(tint,vec3(.991,.879,.679),smoothstep(.13,.147,h)*(1.-smoothstep(.72,.746,h)));
           tint=mix(tint,vec3(.18,.446,.401),1.-smoothstep(.013,.018,abs(h-.653)));
           tint+=.032*sin(st.x*95.+cos(h*68.));
           if(h>.93)tint*=.86+.126*sin(st.x*178.);
           sparkle=.21;
         #endif
         float d=dot(n,key);
         float rim=pow(1.-max(0.,n.z),2.8);
         float spec=pow(max(0.,dot(n,normalize(key+vec3(0.,0.,1.)))),48.);
         vec3 rgb=tint*(.84+.24*d)+vec3(1.,.89,.76)*(.12*rim+sparkle*spec);
         gl_FragColor=vec4(rgb*mix(vec3(1.),vec3(.67,.69,.86),sky.y),1.);
       }`});
    const mesh=mode===2?new T.InstancedMesh(g,mat,88):new T.Mesh(g,mat);
    group.add(mesh);return mesh;
 }
 const jade=[.235,.564,.539],cream=[.989,.865,.654],coral=[.865,.312,.193];
 const profile=[[.001,.04],[.414,.04],[.451,.012],[.49,.016],[.49,.055],[.57,.088],
   [.642,.157],[.694,.318],[.707,.395],[.697,.419],[.677,.432],[.653,.425],
   [.633,.398],[.602,.314],[.572,.248],[.535,.205],[.451,.165],[.344,.147],[.001,.147]];
 const path=new T.SplineCurve(profile.map(([x,y])=>new T.Vector2(x,y)));
 surface(bowl,new T.LatheGeometry(path.getPoints(96),88),jade,1);
 const water=surface(bowl,new T.CircleGeometry(.611,88),jade,3);
 water.rotation.x=-Math.PI/2;water.position.y=.334;
 const clustered=surface(bowl,new T.DodecahedronGeometry(.066,1),[.638,.31,.125],2);
 let seed=23;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const biscuit=new T.Object3D();
 for(let i=0;i<88;i++){
    const layer=i<43?0:i<73?1:2;
    const f=layer===0?i/43:layer===1?(i-43)/30:(i-73)/15;
    const angle=2.39996*i;
    const r=[.514,.423,.314][layer]*Math.sqrt(f);
    biscuit.position.set(r*Math.cos(angle),.234+layer*.097+.032*rand()+.065*r,r*Math.sin(angle));
    biscuit.scale.set(.92+.26*rand(),.69+.2*rand(),.96+.36*rand());
    biscuit.rotation.set(.65*rand(),6*rand(),rand()-.5);
    biscuit.updateMatrix();clustered.setMatrixAt(i,biscuit.matrix);
 }
 function stamp(group,location,normal,radius,color){
   const holder=new T.Group();group.add(holder);holder.position.copy(location);
   holder.quaternion.setFromUnitVectors(vec(0,0,1),normal.normalize());
   const dots=[[0,-.21,.425],[-.64,.16,.206],[-.25,.63,.212],[.25,.63,.212],[.64,.16,.206]];
   for(const [x,y,r] of dots){
      const dot=surface(holder,new T.SphereGeometry(radius*r,14,10),color);
      dot.scale.set(1,1.12,.12);dot.position.set(x*radius,y*radius,-x*x*radius*radius*.68);
   }
 }
 stamp(bowl,vec(.436,.239,.516),vec(.636,-.28,.768),.109,cream);
 // A foil strip with an oval opening at one end, tapering to a flat seal.
 const packet=new T.CylinderGeometry(.193,.075,1.65,32,28, true);
 const a=packet.attributes.position;
 for(let i=0;i<a.count;i++){
    const u=(a.getY(i)+.825)/1.65;
    a.setXYZ(i,a.getX(i)*(1+.27*u),a.getY(i),a.getZ(i)*(.74-.69*u**3));
 }
 packet.computeVertexNormals();
 const foil=surface(tube,packet,coral,4);foil.position.y=1.033;
 const paste=surface(tube,new T.SphereGeometry(.068,24,20),[.968,.592,.384]);
 const seam=surface(tube,new T.TorusGeometry(.074,.012,10,24),cream);
 seam.rotation.x=Math.PI/2;seam.position.y=.212;seam.scale.y=.75;
 stamp(tube,vec(0,.827,.077),vec(0,.02,1),.126,coral);
 const axis=vec(0,1,0),to=vec();
 return s=>{
    const treat=s.kind==='treat';
    root.visible=s.active&&s.offer>.001;
    dishShadow.visible=root.visible&&!treat;
    if(!root.visible)return;
    shared.wave.value=s.wave;shared.left.value=s.remaining;
    bowl.visible=!treat;tube.visible=treat;
    if(treat){
       to.set(-.68,-.24+.092*Math.sin(4*s.elapsed),.83).normalize();
       tube.position.copy(s.goal).addScaledVector(to,(1-s.offer)*2.8);
       tube.quaternion.setFromUnitVectors(axis,to);
       paste.scale.y=2.16-.37*s.lick;
       paste.position.y=.068*paste.scale.y-.018;
       paste.scale.x=.86+.14*s.remaining;
       tube.rotateY(-.29);
    }else{
       bowl.position.set(0,.002,3.52+2.16*(1-s.offer));
       dishShadow.position.z=bowl.position.z;
       dishShadow.material.uniforms.amount.value=.42*s.offer;
       water.visible=s.kind==='water';clustered.visible=!water.visible;
       clustered.count=Math.round(88*(.24+.76*s.remaining));
    }
 };
}

// One smoothly varying light shared by the window, coat and corneal reflection.
// X is amber sun, Y is night, Z is the amount of curtain drawn.
function daylight(hour){
 const ramp=(a,b)=>{const u=Math.min(1,Math.max(0,(hour-a)/(b-a)));return u*u*(3-2*u);};
 const night=1-ramp(5,6.55)+ramp(18.45,20.25);
 const amber=ramp(5,6.55)-ramp(6.55,8.7)+ramp(16.1,18.45)-ramp(18.45,20.25);
 return [amber,night];
}
function createWindow(T,light){
 const w={mode:'sun',curtain:false,time:0,ring:9,swing:0,follow:0,closed:0,brightness:1,
    choose,rustle,wind,step};
 const phases={sun:[0,0],honey:[1,0],moon:[0,1]};
 let aim=phases.sun,prevMinute=-1;
 function choose(mode){
    if(mode!=='clock'&&!Object.hasOwn(phases,mode))return;
    w.mode=mode;prevMinute=-1;
    if(mode!=='clock')aim=phases[mode];
 }
 function rustle(){w.curtain=!w.curtain;wind();}
 function wind(){w.ring=0;}
 function step(dt,enabled=true,local){
    if(w.mode==='clock'){
       const t=local||new Date(),minute=t.getHours()*60+t.getMinutes();
       if(minute!==prevMinute){prevMinute=minute;aim=daylight(minute/60);}
    }
    w.time+=dt;w.ring+=dt;
    const blend=1-Math.exp(-dt*2.96);
    w.closed+=((w.curtain?1:0)-w.closed)*(1-Math.exp(-dt*3.81));
    light.x+=((enabled?aim[0]:0)-light.x)*blend;
    light.y+=((enabled?aim[1]:0)-light.y)*blend;
    light.z+=((enabled?w.closed:0)-light.z)*(1-Math.exp(-dt*6.4));
    w.brightness=1-.394*light.x-.858*light.y-.285*light.z*(1.-light.y);
    w.swing=.553*Math.sin(w.ring*6.74)*Math.exp(-w.ring*.98);
    w.follow=enabled?T.MathUtils.smoothstep(w.ring,.025,.31)*(1-T.MathUtils.smoothstep(w.ring,1.54,2.91)):0;
 }
 return w;
}
// A small ceramic bell, brass rim, red knot and paper sail in the window.
// Use a fixed screen anchor for its accessible touch target as the camera moves.
function makeChime(T,scene,sky){
 const base=new T.Group(),swing=new T.Group(),sail=new T.Group();
 base.add(swing);swing.add(sail);scene.add(base);
 const gold=[.922,.62,.214],thread=[.458,.188,.086],mint=[.12,.529,.486];
 function mesh(group,shape,y,color){
    const item=new T.Mesh(shape,new T.ShaderMaterial({
      uniforms:{sky,ink:{value:new T.Vector3(...color)}},side:T.DoubleSide,
      vertexShader:`varying vec3 N; void main(){N=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 N;uniform vec3 ink,sky;void main(){
         vec3 n=normalize(N);float d=dot(n,normalize(vec3(-.62,.7,.43)));
         vec3 col=ink*(.89+.31*d)+vec3(.98,.93,.87)*(.38*pow(max(0.,dot(n,normalize(vec3(-.34,.36,.85)))),27.)+.125*pow(max(0.,1.-abs(n.z)),3.));
         gl_FragColor=vec4(col*(1.-.18*sky.y),1.);
      }`
    }));
    item.position.y=y;group.add(item);return item;
 }
 function threadTo(group,y,len){
    mesh(group,new T.CylinderGeometry(.66,.66,len,7),y,thread);
 }
 threadTo(base,18,37);
 mesh(base,new T.SphereGeometry(2.4,12,9),36.8,gold);
 const bell=new T.LatheGeometry([[.1,0],[5,-2],[9,-5],[12,-10],[13,-18],[15,-21],[14,-22],[12,-21],[10,-11],[6,-5],[1,-3]].map(([x,y])=>new T.Vector2(x,y)),40);
 mesh(swing,bell,0,mint);
 const rim=mesh(swing,new T.TorusGeometry(14.43,1.14,8,44),-21.54,gold);rim.rotation.x=1.571;
 mesh(swing,new T.SphereGeometry(2.98,16,12),0,gold);
 mesh(swing,new T.SphereGeometry(4.05,16,12),-23.4,gold);
 threadTo(sail,-30,12);
 mesh(sail,new T.BoxGeometry(10.4,25.7,.59),-48,[.991,.834,.591]);
 mesh(sail,new T.BoxGeometry(10.46,2.81,.62),-58.2,[.824,.214,.095]);
 const seal=mesh(sail,new T.CircleGeometry(2.63,16),-46,[.854,.262,.104]);seal.position.z=.31;
 return (w,eye,visible)=>{
    base.visible=visible;
    if(!visible)return;
    const scale=innerHeight<530?.69:innerWidth<610?.79:1;
    const pitch=(eye.top-eye.bottom)/innerHeight;
    const x=Math.min(77,innerWidth*.071),y=innerHeight<530?64:innerWidth<610?86:109;
    base.position.set(eye.left+pitch*x,eye.top-pitch*y,-25).applyQuaternion(eye.quaternion).add(eye.position);
    base.scale.setScalar(pitch*scale);base.quaternion.copy(eye.quaternion);
    swing.rotation.z=w.swing+.034*Math.sin(w.time*2.13);
    sail.rotation.z=.38*w.swing+.041*Math.cos(w.time*2.11);
    sail.rotation.y=.285*Math.sin(w.time*1.26)+.65*w.swing;
 };
}

// Keep the same body mesh, pick surface and joint palette at every quality.
// The three budgets affect only raster resolution and guard hair density.
function createBudget(touch,small,memory=8){
 const mobile=touch||small;
 const budget=mobile?[356000,578000,864000]:[940000,1590000,2500000];
 const ratios=mobile?[1,1.35,1.78]:[1,1.33,1.75];
 const limit=mobile&&memory<=3?1:2;
 let tier=limit,elapsed=0,frames=0,good=0,poor=0,skip=8;
 function sample(ms){
    if(ms<=0||ms>260||skip>0){skip=Math.max(0,skip-1);return false;}
    elapsed+=ms;frames++;
    if(elapsed<1120)return false;
    const avg=elapsed/frames;elapsed=frames=0;
    poor=avg>37?poor+1:0;good=avg<23.7?good+1:0;
    const next=poor>=2?Math.max(0,tier-1):good>=6?Math.min(limit,tier+1):tier;
    if(next===tier)return false;
    tier=next;skip=9;good=poor=0;return true;
 }
 function ratio(w,h,dpr){
    return Math.max(.45,Math.min(ratios[tier],dpr,Math.sqrt(budget[tier]/Math.max(1,w*h))));
 }
 return {mobile,get tier(){return tier;},sample,ratio,
     roots:mobile?(memory<=3?48500:73000):168000,
     count:n=>Math.floor(n*[.48,.76,1][tier])};
}

// Work in the cat's rest frame so that a stroke follows the fur through a roll.
// Both the strand generator and the hand sample this same unperturbed grain.
function coatGrain(point,normal,out,tuft=false){
 const {x,y,z}=point,side=Math.sign(x);
 // Sweep along the back, then turn down over each shoulder and thigh.
 // Use the same field for the player's stroke and both layers of coat.
 const leg=touchEase((2.32-y)/.81);
 const haunch=touchEase((-z-.52)/.91)*touchEase((z+2.55)/.45);
 const shoulder=touchEase((z-.31)/.85)*touchEase((2.16-z)/.65);
 const drape=touchEase((3.24-y)/1.22)*(.79*haunch+.51*shoulder);
 const ruff=touchEase((z-1.28)/.62)*touchEase((3.44-y)/.49);
 out.set(normal.x*.33+x*.57*ruff,-.48-.91*leg-drape-.82*ruff,
         -1.+.91*leg+.36*drape+.38*ruff);
 out.y+=.093*Math.sin(5.9*z-4.12*y+.52*x)*touchEase((y-1.09)/.81);
 out.z+=.074*Math.sin(6.75*y+3.23*z);
 if(z>2.14&&y>3.71)out.set(x*1.71,.97,-.41);
 if(z>2.14&&y<=3.71&&y>3.20)out.set(side,(y-3.47)*1.95-.12,-.59);
 if(y>2.31&&y<3.22&&z>2.14)out.set(x*.74,-1.3,-.58);
 if(y>1.31&&y<2.06&&Math.abs(z)<1.41&&Math.abs(x)<.53)out.set(x*1.33+.33*Math.sin(12*z),-.58,-.91);
 if(y>3.97&&Math.abs(x)>.29)out.set(.11*side,1,-.17);
 if(tuft)out.set(-side,.78,.7);
 if(z< -2.54&&y<2.)out.set(-.21,-.5,-1.);
 return out;
}
function measuredLoad(event){
 // Many touchscreens and all ordinary mice report exactly 0.5 during a press.
 if(!event||!(event.pressure>0))return null;
 if(event.pointerType==='pen'||event.pointerType==='touch'&&Math.abs(event.pressure-.5)>.001)
    return Math.min(1,event.pressure);
 return null;
}
function touchEase(x){
 x=Math.max(0,Math.min(x,1));return x*x*(3-2*x);
}
function createStroke(T){
 const vec=()=>new T.Vector3();
 const center=vec(),normal=vec(),from=vec(),tangent=vec(),grain=vec(),flow=vec();
 const state={center,normal,from,flow,live:false,stamp:false,pressure:0,radius:0,along:0,against:0,
    surprise:0,rough:0,side:1,notice:'',quality:1,point,release,step};
 let firstAt=0,movedAt=-1,lastAt=-1,load=null,zone='',speed=0,alignment=0;
 let travelled=0,cooldown=0,settle=0,lastNotice='',newSample=false;
 const strokes=new Set(['头顶','脸颊','后背','胸口']);
 function point(p,n,area,time,begin,e){
   const elapsed=time-lastAt;
   const fresh=begin||!state.live||center.distanceToSquared(p)>.36||normal.dot(n)<.25;
   if(fresh){
     firstAt=time;speed=alignment=travelled=0;lastNotice='';
     from.copy(p);flow.set(0,0,0);movedAt=-1;
   }else{
     // Ignore inward motion of skin under a stationary finger.
     tangent.subVectors(p,center);
     tangent.addScaledVector(n,-tangent.dot(n));
     const distance=tangent.length();
     if(distance>.0008){
       const delta=Math.min(.105,Math.max(1/165,elapsed));
       if(time-movedAt>.18){speed=alignment=travelled=0;flow.set(0,0,0);}
       tangent.multiplyScalar(1/distance);
       coatGrain(p,n,grain);
       grain.addScaledVector(n,-grain.dot(n)).normalize();
       const alpha=1-Math.exp(-delta*15-distance*4.4);
       speed+=(Math.min(distance/delta,10)-speed)*alpha;
       alignment+=(tangent.dot(grain)-alignment)*alpha;
       flow.lerp(tangent,alpha);
       travelled+=distance;movedAt=time;
     }
   }
   if(Math.abs(p.x)>.055)state.side=Math.sign(p.x);
   state.live=true;newSample=true;
   center.copy(p);normal.copy(n);zone=area;
   lastAt=time;load=measuredLoad(e);
 }
 function release(cancel=false){
   state.live=false;
   if(cancel){
     settle=0;newSample=false;state.notice='';state.pressure=0;
     state.against=state.along=state.surprise=state.rough=0;state.quality=1;
   }
 }
 function step(dt,time){
   const {live}=state;
   const touching=live||newSample;
   const dwell=Math.max(0,time-firstAt);
   const moving=touching?(1-touchEase((time-movedAt-.053)/.16)):0;
   const speedNow=moving*speed;
   const brush=touchEase((speedNow-.055)/.63)*touchEase(travelled/.133);
   const directed=strokes.has(zone)?brush:0;
   // Mouse pressure is an estimate. A held finger settles into the coat.
   const target=load===null?.36+.32*touchEase(dwell/.88)+.10*brush:.154+.846*load;
   state.pressure=touching?target:0;
   state.radius=(zone==='后背'||zone==='胸口'||zone==='肚皮'?.181:.119)+.054*target;
   const firm=touchEase((target-.757)/.211);
   const rush=brush*touchEase((speedNow-3.45)/3.76);
   const reverse=directed*touchEase((-alignment-.12)/.63);
   const following=directed*touchEase((alignment-.12)/.61)*(1-rush)*(1-firm);
   const caution=Math.max(reverse,touching?firm:0,rush);
   state.rough=caution;
   const blend=(a,b,rate)=>a+(b-a)*(1-Math.exp(-dt*rate));
   state.along=blend(state.along,following,following>.1?9.2:3.1);
   state.against=blend(state.against,reverse,reverse>.1?13:3.8);
   settle=blend(settle,caution,caution>.15?13.6:3.62);
   state.quality=Math.max(0,1+.26*state.along-1.53*settle);
   state.surprise*=Math.exp(-dt*4.7);
   state.notice='';
   if(touching&&caution>.47&&time>=cooldown&&(dwell>.061||travelled>.189)){
     state.surprise=.59+.41*caution;cooldown=time+1.24;
   }
   const label=touching&&firm>.58&&dwell>.15?'firm':
     reverse>.62?'against':rush>.59?'fast':following>.65?'along':'';
   if(label&&label!==lastNotice&&travelled>(label==='firm'?-1:.162)){
     lastNotice=label;state.notice=label;
   }
   state.stamp=touching;
   state.sweep=brush;
   newSample=false;
   return state;
 }
 return state;
}


// Spatial bins restrict contact tests to the touched patch. Two RGBA8 texels
// per skin vertex store bend + compression of the coat, slope + dent of skin.
// Strand roots interpolate their source triangle, even across texture seams.
function createCoatLayer(T,g){
 const pos=g.attributes.position.array,norm=g.attributes.normal.array,N=pos.length/3;
 const grid=new Map(),cell=.365;
 const key=(x,y,z)=>x+64*(y+64*z);
 const skin=new Float32Array(N),velocity=new Float32Array(N),loft=new Float32Array(N);
 const softness=new Float32Array(N),target=new Float32Array(N);
 const bend=new Float32Array(N*4),slope=new Float32Array(N*3);
 const active=new Uint32Array(N),marked=new Uint8Array(N);
 const rows=Math.ceil(N/256),pixels=new Uint8Array(rows*512*4);
 const texture=new T.DataTexture(pixels,512,rows,T.RGBAFormat,T.UnsignedByteType);
 texture.needsUpdate=true;
 const lo=new T.Vector3(),hi=new T.Vector3();
 let count=0;
 const layer={texture,lo,hi,step,deformHit,get count(){return count;}};
 for(let i=0;i<N;i++){
    const j=i*3,x=pos[j],y=pos[j+1],z=pos[j+2],ax=Math.abs(x);
    const id=key(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
    if(!grid.has(id))grid.set(id,[]);
    grid.get(id).push(i);
    const eye=((ax-.271)/.159)**2+((y-3.706-(ax-.27)*.15)/.117)**2;
    const nose=(x/.15)**2+((y-3.45)/.116)**2;
    const delicate=z>2.52?touchEase((Math.min(eye,nose)-1)/1.55)*touchEase((Math.abs(y-3.24)+Math.max(0,ax-.21)-.033)/.1):1;
    const face=touchEase((y-2.86)/.68)*touchEase((z-1.52)/.59);
    const body=.33+.67*touchEase((y-.26)/1.14);
    const cheek=touchEase((ax-.16)/.21)*touchEase((z-2.15)/.39)*touchEase((3.70-y)/.19);
    softness[i]=delicate*body*(1-.48*face+.34*cheek)*(1-.7*touchEase((y-3.92)/.32));
    pixels.fill(128,8*i,8*i+8);pixels[8*i+3]=0;
 }
 // The indentation follows the fingertip. A separate swept capsule combs
 // everything between the previous and current sample even at low frame rates.
 function stamp(s,dt){
   const {center:c,from:a,normal:n,flow,radius:r,pressure:p,sweep}=s;
   const radius=2.54*r,inv=1/(r*r),x=c.x-a.x,y=c.y-a.y,z=c.z-a.z;
   const length2=x*x+y*y+z*z;
   const bin=v=>Math.floor(v/cell);
   const x0=bin(Math.min(c.x,a.x)-radius),x1=bin(Math.max(c.x,a.x)+radius);
   const y0=bin(Math.min(c.y,a.y)-radius),y1=bin(Math.max(c.y,a.y)+radius);
   const z0=bin(Math.min(c.z,a.z)-radius),z1=bin(Math.max(c.z,a.z)+radius);
   const attack=1-Math.exp(-32*dt-5*Math.sqrt(length2));
   const slopeRate=1-Math.exp(-23*dt);
   for(let X=x0;X<=x1;X++)for(let Y=y0;Y<=y1;Y++)for(let Z=z0;Z<=z1;Z++){
     const ids=grid.get(key(X,Y,Z));
     if(!ids)continue;
     for(let k=0;k<ids.length;k++){
       const i=ids[k],j=3*i,b=4*i;
       const dx=pos[j]-c.x,dy=pos[j+1]-c.y,dz=pos[j+2]-c.z;
       const h=length2>1e-8?Math.min(1,Math.max(0,-(dx*x+dy*y+dz*z)/length2)):0;
       const q=((dx+h*x)**2+(dy+h*y)**2+(dz+h*z)**2)*inv;
       if(q>6.43)continue;
       const nx=norm[j],ny=norm[j+1],nz=norm[j+2];
       const facing=nx*n.x+ny*n.y+nz*n.z;
       const gate=touchEase((facing-.07)/.64);
       if(!gate)continue;
       if(!marked[i]){marked[i]=1;active[count++]=i;}
       const w=gate*Math.exp(-q)*(.61+.58*p);
       const dot=nx*flow.x+ny*flow.y+nz*flow.z;
       // Do not erase the previous tow direction on a stationary press.
       // The centre follows the finger, while hairs close to its two
       // edges part in opposite directions in the local tangent plane.
       const tx=flow.x-nx*dot,ty=flow.y-ny*dot,tz=flow.z-nz*dot;
       const bx=ny*tz-nz*ty,by=nz*tx-nx*tz,bz=nx*ty-ny*tx;
       const lateral=((dx+h*x)*bx+(dy+h*y)*by+(dz+h*z)*bz)/r;
       const part=Math.max(-.89,Math.min(.89,lateral*1.19))*(.55+.64*p)*softness[i];
       const rate=Math.min(1,w*attack*sweep);
       const follow=1.-.31*part*part;
       bend[b]+=(tx*follow+bx*part-bend[b])*rate;
       bend[b+1]+=(ty*follow+by*part-bend[b+1])*rate;
       bend[b+2]+=(tz*follow+bz*part-bend[b+2])*rate;
       // A pass against the grain leaves tufts standing longer. A return
       // pass in the other direction combs them down immediately.
       loft[i]+=(s.against*softness[i]-loft[i])*rate;
       bend[b+3]+=Math.max(0,Math.min(1,w)-bend[b+3])*attack;
       const d=(dx*dx+dy*dy+dz*dz)*inv;
       const depth=softness[i]*gate*p*Math.exp(-d);
       // A shallow raised rim and its tangent-space gradient catch the light.
       target[i]=depth*(1-.61*d);
       const grad=-.124*inv*depth*(1.61-.61*d);
       const axis=nx*dx+ny*dy+nz*dz;
       slope[j]+=grad*(dx-nx*axis)*slopeRate;
       slope[j+1]+=grad*(dy-ny*axis)*slopeRate;
       slope[j+2]+=grad*(dz-nz*axis)*slopeRate;
     }
   }
   a.copy(c);
 }
 function pack(x){return 128+Math.round(127*Math.max(-1,Math.min(1,x)));}
 function step(s,dt){
   if(s.stamp)stamp(s,dt);
   if(!count)return;
   // Closed-form underdamped spring, omega=34 s^-1, damping ratio=0.765.
   // Skin settles in a fraction of a second. Bent fur remembers the stroke.
   const decay=Math.exp(-26*dt),freq=Math.sqrt(34**2-26**2);
   const cos=Math.cos(freq*dt)*decay,sin=Math.sin(freq*dt)/freq*decay;
   const settle=Math.exp(-1.12*dt),flatten=Math.exp(-2.79*dt),fade=Math.exp(-23*dt);
   lo.setScalar(Infinity);hi.setScalar(-Infinity);
   for(let k=count-1;k>=0;k--){
     const i=active[k],j=3*i,b=4*i,t=8*i;
     const release=Math.exp((-1.93+1.45*loft[i])*dt);
     loft[i]*=settle;
     const error=skin[i]-target[i],v=velocity[i];
     skin[i]=target[i]+error*(cos+26*sin)+v*sin;
     velocity[i]=v*(cos-26*sin)-error*1156*sin;
     target[i]=0;
     let peak=Math.max(Math.abs(skin[i]),Math.abs(velocity[i])*.03,bend[b+3]);
     for(let h=0;h<3;h++){
       peak=Math.max(peak,Math.abs(bend[b+h]),Math.abs(slope[j+h]));
       pixels[t+h]=pack(bend[b+h]);pixels[t+4+h]=pack(slope[j+h]);
       bend[b+h]*=release;slope[j+h]*=fade;
     }
     pixels[t+3]=Math.round(255*bend[b+3]);pixels[t+7]=pack(skin[i]);
     bend[b+3]*=flatten;
     if(peak<.003){
       marked[i]=0;active[k]=active[--count];
       skin[i]=velocity[i]=loft[i]=0;
       bend.fill(0,b,b+4);slope.fill(0,j,j+3);
       pixels.fill(128,t,t+8);pixels[t+3]=0;
     }else{
       lo.x=Math.min(lo.x,pos[j]);lo.y=Math.min(lo.y,pos[j+1]);lo.z=Math.min(lo.z,pos[j+2]);
       hi.x=Math.max(hi.x,pos[j]);hi.y=Math.max(hi.y,pos[j+1]);hi.z=Math.max(hi.z,pos[j+2]);
     }
   }
   lo.addScalar(-.18);hi.addScalar(.18);
   if(count)texture.needsUpdate=true;
 }
 // Same signed displacement as the vertex shader, before skeletal posing.
 function deformHit(array){
   for(let k=0;k<count;k++){
     const i=active[k],j=3*i,t=8*i;
     const depth=(pixels[t+7]-128)/127;
     for(let h=0;h<3;h++){
       array[j+h]+=-.062*depth*norm[j+h]+.024*Math.max(0,depth)*(pixels[t+h]-128)/127;
     }
   }
 }
 return layer;
}

// Four fitted endpoint surfaces share the bind mesh and its UVs. The glTF
// attributes are integer tables rather than extra animated meshes. Index by
// the original skin vertex, including the anchors of each guard hair.
function createFit(T,geometry){
 const poses=['sit','down','loaf','curl'];
 const count=geometry.attributes.position.count,rows=Math.ceil(count/256);
 const table=new Uint16Array(4*256*rows*4);
 const weights=new T.Vector4(0,0,0,0);
 for(let j=0;j<poses.length;j++){
   const key='_FUR_'+poses[j].toUpperCase();
   const attr=geometry.getAttribute(key);
   if(!attr||attr.count!==count||attr.itemSize!==4)throw Error('缺少毛皮数据 '+key);
   const src=attr.array;
   for(let i=0;i<count;i++){
     const t=(i*4+j)*4;
     for(let c=0;c<4;c++)table[t+c]=src[i*4+c];
   }
   geometry.deleteAttribute(key);
 }
 const texture=new T.DataTexture(table,1024,rows,T.RGBAIntegerFormat,T.UnsignedShortType);
 texture.needsUpdate=true;
 function follow(m){
   const lie=m.down*m.down*(1-m.belly)**2;
   // Ease off an endpoint before the torso has rolled into a new frame.
   weights.set(m.sit**2,lie*(1-m.loaf),m.loaf*(1-m.curl)**2,m.curl**2);
 }
 function displace(points,stride=1){
   for(let p=0;p<4;p++){
      const w=weights.getComponent(p)*.4/511;
      if(!w)continue;
      for(let i=0,k=p*4;i<points.length;i+=3,k+=16*stride){
         points[i]+=w*((table[k]&1023)-512);
         points[i+1]+=w*((table[k+1]&1023)-512);
         points[i+2]+=w*((table[k+2]&1023)-512);
      }
   }
 }
 return {follow,displace,texture,weights};
}

// A small, deterministic volume avoids seams between the UV islands.
// Linear mip filtering integrates fibres smaller than the current pixel.
function createDownNoise(T){
 const n=96,values=new Uint8Array(n*n*n);
 let seed=371123;
 for(let i=0;i<values.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   values[i]=seed>>>24;
 }
 const tex=new T.Data3DTexture(values,n,n,n);
 tex.format=T.RedFormat;tex.type=T.UnsignedByteType;
 tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex;
}

// Convert each tapered Blender tube to one camera-facing strip. Work in
// model space until projection so the tip remains continuous when zooming.
function whiskerStrips(T,g){
 const {position,bones4,mix4}=g.attributes;
 const ring=7,steps=16,span=steps*ring,subdivisions=3;
 if(position.count!==48*span)throw Error('胡须的采样数量已改变，请检查导出设置');
 const out=new T.BufferGeometry();
 const indices=[],xyz=[],dir=[],ribbon=[],ids=[],weights=[],roots=[];
 const p=new T.Vector3(),d=new T.Vector3(),pt=new T.Vector3();
 for(let f=0;f<position.count;f+=span){
   const centers=[],radius=[];
   for(let i=0;i<steps;i++){
     const base=f+i*ring;
     // The first vertex is repeated at the UV seam of the exported tube.
     if(p.fromBufferAttribute(position,base).distanceTo(pt.fromBufferAttribute(position,base+1))>.00001)
        throw Error('胡须的 UV 接缝与网格不匹配');
     const center=new T.Vector3();
     for(let j=1;j<ring;j++)center.add(pt.fromBufferAttribute(position,base+j));
     center.multiplyScalar(1/(ring-1));centers.push(center);
     radius.push(center.distanceTo(pt));
   }
   const root=centers[0];
   if(root.y<3.44&&Math.abs(root.x)<.28)roots.push(root);
   const spline=new T.CatmullRomCurve3(centers,false,'catmullrom');
   const count=subdivisions*(steps-1);
   for(let i=0;i<=count;i++){
     const t=i/count,lo=Math.floor(i/subdivisions),u=i/subdivisions-lo;
     const r=radius[lo]*(1-u)+radius[Math.min(lo+1,steps-1)]*u;
     spline.getPoint(t,p);spline.getTangent(t,d);
     const base=xyz.length/3;
     for(const edge of [-1,1]){
       xyz.push(p.x,p.y,p.z);dir.push(d.x,d.y,d.z);ribbon.push(edge,r,t);
       for(let j=0;j<4;j++){ids.push(bones4.array[f*4+j]);weights.push(mix4.array[f*4+j]);}
     }
     if(i>0)indices.push(base-2,base-1,base,base-1,base+1,base);
   }
 }
 out.setIndex(indices);
 for(const [key,a,n] of [['position',xyz,3],['wire',dir,3],['ribbon',ribbon,3],['mix4',weights,4]])
   out.setAttribute(key,new T.Float32BufferAttribute(a,n));
 out.setAttribute('bones4',new T.Uint8BufferAttribute(ids,4));
 // One small rest-space mask. Its centres follow the actual whisker roots,
 // including the slight differences between the two sides of the muzzle.
 const w=256,h=96,dots=new Uint8Array(w*h);
 for(const root of roots){
    const u=(root.x+.32)*400,v=(root.y-3.24)*400;
    for(let j=Math.max(0,Math.floor(v)-11);j<=Math.min(h-1,v+11);j++)
    for(let i=Math.max(0,Math.floor(u)-13);i<=Math.min(w-1,u+13);i++){
       const dx=i+.5-u,dy=j+.5-v-.23*Math.sign(root.x)*dx;
       const l=(dx/3.78)**2+(dy/2.94)**2;
       const weight=.59*Math.exp(-l)+.29*Math.exp(-l*.29)+.12*Math.exp(-l*4.6);
       dots[j*w+i]=Math.max(dots[j*w+i],Math.round(255*weight));
    }
 }
 const map=new T.DataTexture(dots,w,h,T.RedFormat);
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return {strips:out,roots,map};
}

// The two eyes share a fixation. The iris responds more slowly than the
// line of sight and contracts in the window light, even after a camera cut.
function createFocus(){
 let diameter=7.52;
 return function update(dt,time,day,alert,interest,calm){
   const target=7.52+4.08*(1-day)+2.37*alert+1.18*interest-.42*calm+
         .17*Math.sin(time*1.56)+.11*Math.sin(time*2.29);
   diameter+=(target-diameter)*(1-Math.exp(-dt*(target>diameter?3.6:5.9)));
   return Math.max(6.0,Math.min(13.25,diameter));
 };
}


// Split only triangles crossing the lip crease. Preserve all per-corner UVs,
// normals and bone weights. Both edges coincide exactly in the closed pose.
const lipHeight=x=>3.235+.032*Math.exp(-((x/.183)**2))-.025*Math.exp(-(((Math.abs(x)-.098)/.075)**2))+.015*Math.exp(-(((Math.abs(x)-.21)/.066)**2));
function jawAmount(x,y,z){
 if(z<=2.48||y<2.85||y>3.27||Math.abs(x)>.295)return 0;
 const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
 const curve=Math.sqrt(Math.max(0,1-(x/.217)**2));
 return curve*smooth((z-2.48)/.26)*smooth((y-2.85)/.165);
}
function splitLips(T,g){
 const position=g.attributes.position,idx=g.index.array;
 const delta=new Float32Array(position.count),jaw=new Float32Array(position.count);
 for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    delta[i]=y-lipHeight(x);
    if(delta[i]<0)jaw[i]=jawAmount(x,y,z);
 }
 const appended=[],rim=[],triangles=[];
 const attributes=Object.keys(g.attributes);
 for(let j=0;j<idx.length;j+=3){
    const ia=idx[j],ib=idx[j+1],ic=idx[j+2];
    if(position.getZ(ia)<2.53||Math.abs(position.getX(ia))>.345||
       (delta[ia]<0)===(delta[ib]<0)&&(delta[ia]<0)===(delta[ic]<0)){
       triangles.push(ia,ib,ic);continue;
    }
    const corners=[ia,ib,ic],halves=[[],[]],cut=[];
    for(let k=0;k<3;k++){
       const a=corners[k],b=corners[(k+1)%3],low=delta[a]<0;
       halves[+low].push(a);
       if(low===(delta[b]<0))continue;
       const t=delta[a]/(delta[a]-delta[b]);
       const n=position.count+appended.length;
       const pt=new T.Vector3().fromBufferAttribute(position,a).lerp(new T.Vector3().fromBufferAttribute(position,b),t);
       const weight=jawAmount(pt.x,pt.y,pt.z);
       appended.push({a,b,t,weight:0},{a,b,t,weight});
       halves[0].push(n);halves[1].push(n+1);
       cut.push({pt,weight});
    }
    if(cut.length===2&&cut.some(v=>v.weight>0))rim.push(cut);
    for(const half of halves){
       for(let k=2;k<half.length;k++)triangles.push(half[0],half[k-1],half[k]);
    }
 }
 for(const name of attributes){
    const att=g.attributes[name],n=att.itemSize;
    const values=new att.array.constructor((position.count+appended.length)*n);
    values.set(att.array);
    appended.forEach(({a,b,t},j)=>{
       for(let k=0;k<n;k++){
         const bone=name==='bones4'||name==='mix4';
         const w=bone?(t>.5?1:0):t;
         values[(position.count+j)*n+k]=att.array[a*n+k]*(1-w)+att.array[b*n+k]*w;
       }
    });
    g.setAttribute(name,new T.BufferAttribute(values,n,att.normalized));
 }
 const w=new Float32Array(position.count+appended.length);
 w.set(jaw);
 appended.forEach((v,i)=>w[position.count+i]=v.weight);
 g.setAttribute('mandible',new T.BufferAttribute(w,1));g.setIndex(triangles);
 return rim;
}
function swingJaw(v,angle){
 const y=v.y-3.226,z=v.z-2.536,c=Math.cos(angle),s=Math.sin(angle);
 v.y=3.226+c*y-s*z-.017*angle*Math.exp(-((v.x/.055)**2));
 v.z=2.536+s*y+c*z;
 return v;
}

// The palate, tapered teeth and tongue live in head space, including in profile.
// The palate spans the exact pairs of edges created above, with depth at mid-gape.
function createMouth(T,cat,rim,params,head){
 const mouth=new T.Group();cat.add(mouth);mouth.matrixAutoUpdate=false;
 const pivot=new T.Vector3(0,3.40,2.02);
 const back=new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z);
 const local=new T.Matrix4(),front=new T.Vector3();
 function surface(count,faces,kind){
   const g=new T.BufferGeometry();
   const p=new T.BufferAttribute(new Float32Array(3*count),3);
   const color=new T.BufferAttribute(new Float32Array(3*count),3);
   g.setIndex(faces);g.setAttribute('position',p);g.setAttribute('tint',color);
   const material=new T.ShaderMaterial({
     side:T.DoubleSide,
     vertexShader:'attribute vec3 tint;varying vec3 c,n,sampleAt;void main(){sampleAt=position;c=tint;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader:`varying vec3 c,n,sampleAt;
     void main(){
       vec3 v=normalize(n+vec3(.00001));if(v.z<0.)v=-v;
       float l=max(0.,dot(v,normalize(vec3(-.48,.69,.56))));
       float gloss=pow(max(0.,dot(v,normalize(vec3(-.26,.48,1.)))),28.);
       float grain=fract(sin(dot(floor(sampleAt*253.),vec3(11.74,34.23,2.54)))*8192.)-.5;
       gl_FragColor=vec4(c*(.78+.273*l+.074*grain)+${kind==='tongue'?'vec3(.161,.119,.116)*gloss*smoothstep(.31,.76,c.r)':'vec3(.042,.023,.019)*gloss'},1.);
     }`
   });
   const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mouth.add(mesh);
   return {p,color,mesh,done(){p.needsUpdate=color.needsUpdate=true;g.computeVertexNormals();}};
 }
 const rings=26,faces=[];
 for(let j=0;j<rim.length;j++)for(let k=0;k<rings;k++){
   const i=2*(j*(rings+1)+k);faces.push(i,i+1,i+2,i+2,i+1,i+3);
 }
 const throat=surface(rim.length*(rings+1)*2,faces,'throat');
 const jaw=new T.Vector3();
 const tv=34,tu=48,links=[];
 for(let v=0;v<tv;v++)for(let u=0;u<tu;u++){
    const i=v*tu+u,j=v*tu+(u+1)%tu;
    links.push(i,j,i+tu,j,j+tu,i+tu);
 }
 const tongue=surface(tu*(tv+1),links,'tongue');
 const teeth=new T.Group();mouth.add(teeth);
 const ivory=new T.ShaderMaterial({
  vertexShader:'varying vec3 n;varying float h;void main(){h=-position.y;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 n;varying float h;
  void main(){
    float k=.68+.255*max(0.,dot(normalize(n),vec3(-.56,.51,.64)));
    k+=.083*pow(max(0.,dot(normalize(n),normalize(vec3(-.52,.18,1.)))),24.);
    vec3 shade=mix(vec3(.518,.282,.229),vec3(.973,.901,.791),smoothstep(.004,.039,h));
    gl_FragColor=vec4(k*shade,1.);
  }`
 });
 // Small incisors follow the curved edge behind the upper pads. Curve the
 // canines back toward the palate, rounding the points at their narrow ends.
 const point=(x,y)=>new T.Vector2(x,y);
 const fang=new T.LatheGeometry([point(.0004,-.074),point(.0029,-.072),point(.007,-.059),
    point(.014,-.041),point(.019,-.021),point(.018,.008)],20);
 const incisor=new T.LatheGeometry([point(.001,-.039),point(.009,-.038),point(.0118,-.034),
    point(.0123,-.022),point(.009,.003)],16);
 for(const sign of [-1,1]){
    const geometry=fang.clone(),positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
       const h=Math.max(0,-positions.getY(i)/.074);
       positions.setZ(i,positions.getZ(i)-.014*h*h);
       positions.setX(i,positions.getX(i)+sign*.004*Math.sin(h*Math.PI));
    }
    geometry.computeVertexNormals();
    const tip=new T.Mesh(geometry,ivory);
    tip.position.set(sign*.133,3.247,2.881);tip.rotation.x=.232;tip.rotation.z=-sign*.062;
    teeth.add(tip);
    for(let i=0;i<3;i++){
       const x=sign*(.0125+i*.025);
       const tooth=new T.Mesh(incisor,ivory);
       tooth.position.set(x,3.25-.0012*i,2.925-.004*i);
       tooth.scale.set(1,.973+.044*i,.74);
       tooth.rotation.x=.11;tooth.rotation.z=sign*.04*i;
       teeth.add(tooth);
    }
 }
 return function update(open,lick,water=false,reach=0,handLick=0){
    const angle=params.gape.value=.905*open+.146*lick;
    mouth.visible=angle>.003;if(!mouth.visible)return;
    local.setFromMatrix3(params.pose.value).setPosition(front.copy(pivot).add(params.nudge.value)).multiply(back);
    mouth.matrix.multiplyMatrices(head,local);mouth.matrixWorldNeedsUpdate=true;
    for(let i=0;i<rim.length;i++)for(let s=0;s<2;s++){
       const {pt,weight}=rim[i][s];
       swingJaw(jaw.copy(pt),angle*weight);
       for(let j=0;j<=rings;j++){
          const t=j/rings,bend=Math.sin(t*Math.PI),edge=Math.min(t,1-t);
          const depth=weight*angle*(.237*bend**.86-.046*Math.exp(-((edge-.06)**2)*720)*Math.min(1,edge*38));
          const a=(i*(rings+1)+j)*2+s;
          throat.p.setXYZ(a,pt.x,pt.y+(jaw.y-pt.y)*t,pt.z+(jaw.z-pt.z)*t-depth);
          const gum=Math.exp(-(((edge-.066)/.087)**2));
          const ridge=.5+.5*Math.cos(121*pt.x+Math.sin(t*24));
          const papilla=ridge*Math.exp(-(((t-.08)/.081)**2))*.086;
          const palate=.023*Math.cos(t*92+pt.x*pt.x*61)*Math.exp(-(((t-.232)/.115)**2));
          const fold=Math.cos(49*pt.x+10*t)*.033*Math.exp(-(((t-.13)/.16)**2));
          const light=.226*(1-weight)+.082*t**4+.026*Math.cos(pt.x*29)*bend+fold+papilla+palate;
          const depthShade=.119+.087*Math.cos(t*6.28);
          throat.color.setXYZ(a,.084+depthShade+.344*gum+light,
             .019+.23*depthShade+.194*gum+.31*light,.047+.32*depthShade+.151*gum+.33*light);
       }
    }
    throat.done();
    teeth.visible=open>.184;
    teeth.scale.y=Math.min(1.,open*1.64);
    teeth.position.y=3.249*(1-teeth.scale.y);
    tongue.mesh.visible=open>.204||lick>.075;
    if(!tongue.mesh.visible)return;
    for(let j=0;j<=tv;j++){
      const v=j/tv,tip=Math.sqrt(Math.max(.00001,1-Math.max(0,(v-.703)/.297)**2));
      // Reach past the chin and roll the tip up towards the finger. Leave
      // the contact point used for drinking and eating unchanged.
      const reachTip=handLick*v**3;
      const z=2.631+v*(.287-.092*open+.161*lick)+.034*reachTip;
      // Follow the incisor arc at the front, keeping the tongue rooted farther back.
      const bottom=.427*Math.sin(.905*open);
      const y=3.234-bottom*(.209+.745*v+.079*Math.sin(v*3.15))-.098*lick*v*v+.035*open*v**6-(water?.056*lick*v**4:0)-reachTip*(.085-.041*v**7)
               +handLick*v*(.094*Math.sin(Math.PI*v)+.078*(1-handLick));
      for(let k=0;k<tu;k++){
         const a=2*Math.PI*k/tu,x=Math.cos(a),h=Math.sin(a);
         const crease=Math.exp(-x*x*72)*Math.max(0,h)*tip*(.4+.56*v);
         const i=j*tu+k;
         const root=(1-v)*open,curve=x*x*tip;
         tongue.p.setXYZ(i,x*(.079+.034*open)*tip+.007*lick+.78*reach*v**3,
             y+(h>0?.058:.033)*h*tip*(.339+.661*open+.195*reachTip)-.012*crease+open*(.043-.112*(1-v)**3)*curve,
             z+.006*h*tip+.024*root-.04*open*curve);
         // Shade continuously from the recess to the rounded tongue tip.
         const u=Math.min(1,Math.max(0,(v-.29)/.55));
         const out=(1-open*(1-u*u*(3-2*u)))*(1-.41*handLick*Math.max(0,Math.min(1,(.82-v)/.22)));
         const speckle=.026*Math.sin(k*42.71+j*9.13)*Math.cos(j*23.74-k*12.06);
         const light=.37+.59*v-.125*crease+speckle-.087*x*x+.094*h;
         const pink=.944*light*(1-.27*handLick*(1-u));
         tongue.color.setXYZ(i,.176+(pink-.176)*out,
             .035+((.23+.233*v)*light-.035)*out,.063+((.299+.184*v)*light-.063)*out);
      }
    }
    tongue.done();
 };
}

// Sample offsets in the gapless mono bank. Regenerate with sound_bank.py.
const mikanBank={"rate":32000,"length":4880525,"clips":{"meow":[[0,19467,"0cffffffffeefedcbbbbba875300000"],[22347,16870,"9ffffeedddccbbba98766654000"],[42097,15830,"02fffffeede99976755320000"]],"trill":[[60807,13996],[77683,15031],[95594,12122],[110596,16970],[130446,16938]],"reply":[[150264,13552,"003175dfffffddbb953200"],[166696,11788,"0bfefdcb97532100000"]],"pip":[[181364,16829,"0008fddfdba5000000000000000"],[201073,14043,"000bffffec996623420000"],[217996,12537,"bfdfe976543221000000"]],"peep":[[233413,13617,"00ffffdeca887742200000"],[249910,12180,"00009effb77622000000"]],"dream":[[264970,17762],[285612,21430]],"purr":[[312482,389858],[710340,271360],[989700,304960]],"sleep":[[1302660,347654],[1658314,262046],[1928360,256301]],"birds":[[2192661,377920]],"wind":[[2578581,358080]],"rain":[[2944661,372480]],"sniff":[[3322581,7330],[3332791,7768],[3343439,8862],[3355181,9409]],"yawn":[[3367470,51146],[3421496,50872]],"fur":[[3477808,77374]],"ruffle":[[3563182,64112]],"nuzzle":[[3632734,23499],[3659113,22965],[3684958,20644]],"step":[[3708482,5668],[3742758,5668],[3792548,5668],[3826824,5668],[3876614,5668],[3900303,5668],[3923992,5668],[3948054,5668]],"knead":[[3717030,12261],[3751306,12261],[3801096,12261],[3835372,12261],[3885162,12261],[3908851,12261]],"kick":[[3732171,7707],[3766447,7707],[3816237,7707],[3850513,7707]],"land":[[3777034,12634],[3861100,12634],[3932540,12634]],"shift":[[3956602,21079],[3980561,22609],[4006050,20348],[4029278,27444]],"leap":[[4059602,11287],[4073769,13371],[4090020,11659]],"feather":[[4104559,8333],[4115772,8499],[4127151,9247]],"jingle":[[4139278,9776],[4151934,13539],[4168353,13926],[4185159,16247]],"bell":[[4204286,127731]],"curtain":[[4334897,39497],[4377274,44445]],"bowl":[[4424599,11743],[4439222,13885]],"pour":[[4455987,17397],[4476264,17833]],"packet":[[4496977,19283],[4519140,21269]],"kibble":[[4543289,10071],[4556240,12989],[4572109,11608],[4586597,15655],[4605132,10793],[4618805,15248]],"water":[[4636933,8283],[4648096,8283],[4659259,8283],[4670422,8283],[4681585,8283],[4692748,8283],[4703911,8283],[4715074,8283]],"treat":[[4726237,8033],[4737150,7968],[4747998,9992],[4760870,10417],[4774167,9764],[4786811,9568]],"lick":[[4799259,9101],[4811240,8867],[4822987,9718],[4835585,7634]],"swallow":[[4846099,17348],[4866327,11318]]},"breaths":{"312482":"a692795e432b170903040c1b2e445d768ea4b8c9d6dee2e1dbd1c3b3a39489817e7f848b949ea8b2bac0c5c7c6c2bbb3a99f97908d8c8e939aa1aab4bdc6ced5d8d8d4cbbdac998573655c595d66748598abbdccd8e0e3e2dcd2c4b4a393857a73717379838f9caab7c3cdd3d6d3cbbead99846f5c4c413a383a3f47505962696f72747473706b645b50433322100000000000000000031427394957636c73797d82878c90949696938d84796c5f53494341444c5866788a9caebecedce8f2fafffffbf2e4d2bda89380726965656970777e848788888785827f7a746b5f514233251b16171e2c3e556d88a2bbd3e8fbffffffffffffffedd7bea58e79695e59595e66727f8d9aa7b2babfc0bdb6aa9a8773604f423b3a3f4957687b8d9eadb9c0c3bfb6","710340":"6e71716e686159524d49494b5058616b757f878d91918f8a82786c5f5144382e251e1814100d0b09060401000000000000060e192635455564727e888e92928f8982786d61554a4037302924201c191613110e0c0b0a0b0d1117202b3948596b7b8b99a4adb2b4b3aea79d9185786c6259534f4d4d4f545b64718092a6bbd1e5f7fffffffffffff1dfcbb7a28f7d6d5f52483f373029241f1a171516191e2733425264768696a3adb4b8b9b6b0a89d918375685b4f453d36302b2724211f1d1b1a1a1b1f242b343f4b566069","989700":"8583838385888d949ca6b2bfccd9e4eef5f8f8f4ede4dacfc5bbb3ada7a29d98928b847d76706b67656464656564625f5b554e463d342b221a120b0501000000000000071322364c657f99b2c8dbeaf5fbfdfbf6f0e7ded5cdc6c0bbb7b4b2afadaaa7a4a09b97918c86817c77726e6b6967666463615f5c59544e48403830271f18120d0908080b121d2b3f577290aecce7fdfffffffffffff5e6d5c5b5a79a8e837a736e6c6b6c6f73777b7f80817f7c78736d68635d58524c453e373029241f1b1919191b1e22262b30363d454f5c6b7e92a7bccfdee8ecebe5dbcfc2b5a99f97908b87","1302660":"251f1a15120f0e0d0e10141a222d3a4a5b6f8397abbed0dfebf4fafcfbf6ede2d5c6b7a99e9693949ba6b5c5d4e2ebefede6dbcdbcac9c8f8379726b655f58514a433d3836373c455263778fa7c0d7ecfcfffffffffeeedbc6af9a86776c67686f7b8da1b8cee3f4fffffffdeedac3a98f755e49382a1e160f0a070402000000000000000003070d141e2b394a5d71869bafc2d2e0eaf1f5f5f1e9dfd1c2b1a08e7e70645b565559606a78889aacbdccd7dfe1ded6c9b8a5907c675545372b2119140f0b090705040302020202030406090d131b24303e4e5f728497a9b9c8d5dfe7ecedebe6ddd1c3b3a292847a7472767d8997a5b3bec6c8c6bfb4a5948271605043372d","1658314":"291e17110e0d0d0f13181f27313d4b5b6c7e91a4b6c8d7e3ecf2f3f0e9ddcdbba7927e6b5c50484545494f58616a72787b7c79746d63594e43382f27201a15120f0d0c0b0a0a0a09090808070504030201000000000205090f18222f3e4e5f728496a7b7c5d1dbe2e7e8e6e1d8cbbdac9a8776675b535051565f6a7580888e908e8880766c6259524d4b4a4a4b4b4b4a48443f39322a231c150f0b070401000000000104070b121a24314052667b92a9c0d5e7f7fffffffffffff2e3d1bea9937e69564435","1928360":"9ea8afb1aea6998a79675647392e26201d1c1d20262e38455465788ca0b4c7d7e4eef3f3ede3d4c1ac957e68554538302c2c2f363e48525c656c6f706e6860574c40352b231b15100c0907050402010000000000000002060b121b263445576b8095a8b9c6d0d6d7d4cdc2b4a4938271615449423f40454d586573818d969b9d9a948a7f73675c524a433e3935302b26211b16110c08050302020305090f17212e3e51667c93abc1d5e7f6fffffffffffef2e2d0bca89483756b67686d778391"}};

// A single decoded bank, local to this game. Times are in audio seconds.
// The same mixer drives the player, the offline captures and the sound tests.
function createCatAudio(ctx,buffer,random=Math.random,observe=null){
 const {rate,length,clips}=mikanBank;
 if(!buffer||Math.abs(buffer.duration-length/rate)>.12)throw Error('声音文件不完整');
 // Some decoders expose the Xing encoder delay, others trim it themselves.
 const offset=buffer.duration-length/rate>.03?1105/rate:0;
 const output=ctx.createGain(),limit=ctx.createDynamicsCompressor();
 limit.threshold.value=-12;limit.knee.value=8;limit.ratio.value=4;
 limit.attack.value=.003;limit.release.value=.18;
 output.gain.value=0;
 output.connect(limit);limit.connect(ctx.destination);
 // A short, damped stereo room response ties the close mics to the window.
 // The dry path is untouched and nothing is audible without a recorded take.
 const space=ctx.createConvolver(),roomTone=ctx.createBiquadFilter();
 const room=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*.195),ctx.sampleRate);
 let seed=6194;
 for(let c=0;c<2;c++){
    const wave=room.getChannelData(c);
    for(let j=0;j<wave.length;j++){
       const t=j/ctx.sampleRate;
       seed=(Math.imul(seed,1664525)+1013904223)>>>0;
       if(t>.007+c*.002)wave[j]=(seed/2147483648-1)*.013*Math.exp(-29*t);
    }
    for(const [ms,level] of [[8,.087],[14,-.064],[23,.041],[38,.028]])
       wave[Math.round((ms+c*1.63)*ctx.sampleRate/1000)]=level;
 }
 space.normalize=false;space.buffer=room;
 roomTone.type='lowpass';roomTone.frequency.value=4800;roomTone.Q.value=.45;
 output.connect(roomTone);roomTone.connect(space);space.connect(limit);
 const active=new Set(),beds=new Map(),last={},recent={},queues={};
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const rnd=(a,b)=>a+(b-a)*random();
 let on=false,voice=null,lastCall=-10,prev=null,called=false,dreamAt=Infinity;
 function choose(name){
    const n=clips[name].length;
    let bag=queues[name];
    if(!bag?.length){
       bag=queues[name]=Array.from({length:n},(_,i)=>i);
       for(let k=n-1;k>0;k--){
          const i=Math.floor(random()*(k+1));
          [bag[i],bag[k]]=[bag[k],bag[i]];
       }
       if(name==='meow'&&last[name]===undefined){
          const i=bag.indexOf(0);
          [bag[i],bag[n-1]]=[bag[n-1],bag[i]];
       }
       if(n>1&&bag[n-1]===last[name]) [bag[0],bag[n-1]]=[bag[n-1],bag[0]];
    }
    return last[name]=bag.pop();
 }
 function stop(v,t,fade=.008){
    if(!v||v.stopped)return;
    v.stopped=true;
    v.gain.gain.setTargetAtTime(0,t,fade);
    v.source.stop(t+fade*6.6);
    if(voice===v)voice=null;
 }
 function play(name,t,volume=1,pan=0,speed=1,group='',loop=false,index=choose(name)){
    if(!on)return;
    const [a,n,jaw]=clips[name][index];
    const start=a/rate+offset,seconds=n/rate;
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    const place=ctx.createStereoPanner?.();
    const contact=['water','treat','kibble','step','knead','kick'].includes(name);
    const pitch=speed*(loop?1:contact?rnd(.946,1.058):rnd(.975,1.025));
    const amp=volume*(loop?1:contact?rnd(.72,1.09):rnd(.91,1.04));
    source.buffer=buffer;
    source.playbackRate.value=pitch;
    gain.gain.value=amp;
    source.connect(gain);
    if(place){
       place.pan.value=clamp(pan,-.82,.82);
       gain.connect(place);place.connect(output);
    }else gain.connect(output);
    const v={source,gain,place,start:t,end:loop?Infinity:t+seconds/pitch,
       name,group,amp,pan,jaw,pitch,index,seconds,curve:mikanBank.breaths?.[a]};
    // Keep polyphony bounded for rapid pointer gestures. Stop positions include
    // the end of the recording so the following take can never spill into it.
    for(const s of active)if(s.end<=t||s.stopped)active.delete(s);
    if(active.size>=20)stop([...active].find(s=>s.end!==Infinity),t);
    active.add(v);
    source.onended=()=>{active.delete(v);source.disconnect();gain.disconnect();place?.disconnect();};
    if(loop){
       source.loop=true;source.loopStart=start;source.loopEnd=start+seconds;
       v.offset=rnd(0,seconds*.88);
       source.start(t,start+v.offset);
    }else source.start(t,start,seconds);
    recent[name]=t;
    if(observe)observe({name,index,t,pan,pitch,amp,seconds,loop,offset:v.offset});
    return v;
 }
 // Stop reading the texture when the hand is still. No silent loops running
 // in the background. Random starts give even brief strokes different grains.
 function bed(name,t,level,pan,slew,style=null){
    let v=beds.get(name);
    if(level<.006)level=0;
    if(level===0&&!v)return;
    // Let overlapping recordings trade places before one cycle repeats.
    // Do not restart a take on every small change of pressure.
    if(v&&level&&v.curve&&t-v.start>1.28&&((v.style!==style&&t-v.start>2.76)||t-v.start>v.seconds-.57)){
       stop(v,t,.21);v=null;
    }
    if(!v){
       const last=beds.get(name);
       let index=style??choose(name);
       if(last?.index===index&&last?.curve)index=(index+1+(random()<.36?1:0))%clips[name].length;
       v=play(name,t,0,pan,1,'',true,index);
       v.style=style;
       beds.set(name,v);
    }
    if(!level&&!v.amp){
       if(t-v.offAt>slew*6){stop(v,t);beds.delete(name);}
       return;
    }
    if(!level||!v.amp||Math.abs(v.amp-level)>.009){
       v.gain.gain.setTargetAtTime(level,t,slew);
       v.amp=level;if(!level)v.offAt=t;
    }
    if(v.place&&Math.abs(v.pan-pan)>.04){
       v.place.pan.setTargetAtTime(clamp(pan,-.8,.8),t,.054);v.pan=pan;
    }
 }
 // A frame samples the recording that is actually playing, including
 // its random start and loop wrap. Use a separate idle clock when muted.
 function breath(t=ctx.currentTime){
    if(!on)return null;
    for(const name of ['sleep','purr']){
       const v=beds.get(name);
       if(!v?.curve||!v.amp)continue;
       const n=v.curve.length/2;
       const pos=((v.offset+Math.max(0,t-v.start)*v.pitch)%v.seconds)*n/v.seconds;
       const i=Math.floor(pos);
       const read=j=>parseInt(v.curve.slice(2*j,2*j+2),16)/255;
       return (1-pos+i)*read(i)+(pos-i)*read((i+1)%n);
    }
    return null;
 }
 function quiet(group,t){
    for(const v of active)if(v.group===group&&v.end>t)stop(v,t);
 }
 function say(name,t,vol=1,rest=3.5,pan=0,speed=1){
    if(!on||t-lastCall<rest||voice&&t<voice.end+.11)return;
    voice=play(name,t,vol,pan,speed,'voice');lastCall=t;
 }
 function fresh(name,t,gap){return t-(recent[name]??-100)>gap;}
 function toggle(value,t=ctx.currentTime){
    if(value===on)return;
    on=value;
    output.gain.setTargetAtTime(on?1.16:0,t,on?.024:.007);
    if(!on){
       for(const v of active)stop(v,t);
       active.clear();beds.clear();prev=null;voice=null;called=false;
    }
 }
 function windowSound(fabric=false,t=ctx.currentTime){
    if(!on)return;
    if(fabric&&fresh('curtain',t,.21)){
       quiet('drape',t);
       play('curtain',t,.94,-.43,1,'drape');
    }
    if(fresh('bell',t,.35)){
       quiet('chime',t);
       play('bell',t+(fabric?.135:.009),fabric?.49:.95,-.54,rnd(.98,1.017),'chime');
    }
 }
 function hello(t=ctx.currentTime){
    if(fresh('trill',t,10))say('trill',t,.72,5);
 }
 function jaw(t){
    if(!voice?.jaw||t>=voice.end)return 0;
    // Follow the vowel of this specific take. A closed-mouth trill does not
    // open the jaw, and the player's feeding animation has priority.
    const x=(t-voice.start)*voice.pitch*50;
    const k=Math.floor(x),a=voice.jaw;
    const amp=i=>parseInt(a[i]||'0',16)/15;
    return .205*((1-x+k)*amp(k)+(x-k)*amp(k+1));
 }
 function tick(s,t=ctx.currentTime){
    if(!on)return 0;
    const {motion:m,meal,hunt,nap,knead,act,hand,face}=s;
    const pan=clamp(s.pan,-.46,.46);
    const close=clamp(.79+.26*s.focus,.76,1.22);
    const playPan=clamp(hunt.pom.x*.26,-.63,.63);
    const eating=meal.active,playing=hunt.active,cat=!(eating||playing||nap.active);
    const touchPan=clamp(pan+hand.center.x*.32,-.68,.68);
    const closeUp=s.closeUp||{};
    const first=!prev;
    const old=prev||{};
    const cross=(action,u)=>m.action===action&&m.goal===action&&m.progress>=u&&
       (old.action===action?old.progress<u:!first||m.progress<.07);
    const newPhase=phase=>meal.phase===phase&&old.dishPhase!==phase;
    const pace=s.automatic?.82:1;
    if(playing!==!!old.playing)quiet('toy',t);
    if(old.eating&&(!eating||meal.phase==='switch'&&old.dishPhase!=='switch'))quiet('dish',t);
    if(old.action==='wash'&&m.goal!=='wash'||old.action==='yawn'&&m.goal!=='yawn')quiet('face',t);
    if(eating||nap.phase==='sleep'||m.action==='wash'||m.action==='yawn'||act.notice==='pause'){
       if(voice&&t<voice.end)stop(voice,t);
    }
    // The approach begins after the pose transition, not when its button
    // is clicked. Never wake a sleeping cat with a greeting sound.
    if(!cat||m.goal!=='walk')called=false;
    if(cat){
       if(cross('walk',.041)){
          if(s.automatic)say('reply',t,.98*pace,4,pan);
          else called=true;
       }
       // A call immediately after unmuting waits for the welcome trill.
       if(called&&m.action==='walk'&&m.progress<.69&&(!voice||t>voice.end+.14)){
          say('meow',t,.98,.45,pan);
          if(voice?.name==='meow'&&voice.start===t)called=false;
       }
       if(cross('rub',.165)){
          say('trill',t,.82,2.55,pan);
          play('nuzzle',t,.71,pan);
       }
       if(act.notice==='cheek'||act.notice==='chin')say('reply',t,.86,4.7,pan);
       if(!s.guide&&(act.notice==='again'||s.again))say('trill',t,.73,2.7,pan);
       if(closeUp.peek>.36&&!(old.peekHand>.36)&&fresh('peep',t,10)&&!s.guide)
          say('peep',t,.86,1.84,pan);
       if(closeUp.lick>.18&&!(old.lickHand>.18)&&fresh('lick',t,.35)){
          if(voice&&t<voice.end)stop(voice,t);
          play('lick',t,.81,touchPan,1.02,'face');
       }
       if(closeUp.stretch>.29&&!(old.stretch>.29))play('step',t,.56,pan+.16*closeUp.pawSide,.94);
       if(closeUp.bump>.26&&!(old.bump>.26)&&fresh('nuzzle',t,1.35))play('nuzzle',t,.55,touchPan);
       if(act.notice==='pause')play('shift',t,.93,touchPan,1.21);
       if(!first&&hand.live&&!old.hand&&!s.guide&&s.gentle&&fresh('trill',t,6.3)&&
          (s.zone==='下巴'||s.zone==='脸颊')&&random()<.52)say('trill',t,.66,4.5,pan);
       if(cross('wash',.248)||cross('wash',.335))play('lick',t,.87,pan,.99,'face');
       if(cross('wash',.429)||cross('wash',.681))play('nuzzle',t,1,pan-.11,1.17,'face');
       if(cross('yawn',.232))play('yawn',t,.93,pan,1,'face');
       if(!first&&((s.noseAt!==old.noseAt)||Math.max(act.sniff,closeUp.sniff||0)>.43&&old.sniff<=.43)&&fresh('sniff',t,.205))
          play('sniff',t,.94*close,pan);
    }
    if(nap.phase==='sleep'){
       if(old.nap!=='sleep')dreamAt=t+rnd(6.8,10.8);
       if(nap.peek>.08||hand.live)dreamAt=t+8;
       else if(t>=dreamAt){
          play('dream',t,.59*close,pan,.94,'dream');
          dreamAt=t+rnd(29,48);
       }
    }else if(old.nap==='sleep')quiet('dream',t);
    if(nap.phase==='wake'&&old.nap==='sleep')say('trill',t,.68,3.7,pan,.92);
    if(nap.phase==='sleep'&&nap.peek>.25&&old.peek<=.25&&fresh('sniff',t,1.8))
       play('sniff',t,.58,pan,.86);
    if(!first&&!playing&&fresh('shift',t,.42)){
       for(const key of ['belly','down','sit','loaf','curl','bow']){
          if(m[key]>=.52&&old[key]<.52||m[key]<.53&&old[key]>=.53){
             play('shift',t,key==='belly'?.8:.48,pan);break;
          }
       }
    }
    for(let i=0;i<4;i++)if(m.footfalls&(1<<i))
       play('step',t,(i>=2?.66:.86)*close,pan+(i%2?-.16:.16),i>=2?.94:1.04);
    for(let i=0;i<2;i++)if(knead.beats&(1<<i))
       play('knead',t,close*(.69+.18*knead.effort),pan+(i?-.245:.245),i?.975:1.025);
    if(eating){
       if((newPhase('ready')||newPhase('sniff'))&&(meal.kind!==old.kind||!old.eating||old.dishPhase==='switch')){
          if(meal.kind==='treat')play('packet',t,.85,.13,1,'dish');
          else{
             play('bowl',t,.86,.03,1,'dish');
             if(meal.kind==='kibble')play('pour',t+.066,.69,.07,1,'dish');
          }
       }
       if(meal.phase==='sniff'&&meal.scent>.43&&old.scent<=.43&&fresh('sniff',t,.23))
          play('sniff',t,.91,pan,1,'dish');
       if(meal.sound){
          const bitePan=meal.kind==='treat'?meal.goal.x*.39:pan;
          play(meal.sound,t,close,bitePan,1,'dish');
       }
       if(meal.phase==='lift'){
          if(meal.swallow>.31&&old.swallow<=.31)play('swallow',t,.71,pan,1,'dish');
          if(meal.lick>.34&&old.lick<=.34)play('lick',t,.82,pan,1,'dish');
       }
    }
    if(playing){
       const bits=hunt.sound;
       if(bits&1)play('leap',t,1,playPan,.99,'toy');
       if(bits&2)play('jingle',t,1.06,playPan,1,'toy');
       if(bits&4)play('land',t,.86,playPan,.99,'toy');
       if(bits&8)play('kick',t,.73,playPan,1.06,'toy');
       if(hunt.phase==='miss'&&old.hunt!=='miss')say('pip',t,.72,3.2,pan);
       if(hunt.phase==='roll'&&old.hunt!=='roll')play('shift',t,.67,playPan,.89,'toy');
       const turning=old.vx*hunt.velocity.x<0;
       if(hunt.phase==='watch'&&hunt.flutter>.28&&fresh('feather',t,.39)&&
          (old.flutter<=.28||turning||fresh('feather',t,.91))){
          play('feather',t,.28+Math.min(.47,hunt.flutter*.57),playPan,rnd(.9,1.13),'toy');
          if(hunt.flutter>.46&&fresh('jingle',t,1.1))play('jingle',t,.36,playPan,.96,'toy');
       }
       if(hunt.phase==='roll'&&hunt.tug.length()>.059&&fresh('jingle',t,.62))
          play('jingle',t,.48,playPan,1.07,'toy');
    }
    const busy=eating||playing||face.yawn>.04||act.avoid>.15;
    const duck=voice&&t<voice.end?.4:1;
    const rumble=busy?0:Math.min(1,s.comfort)*(nap.phase==='sleep'?.38:1)*close*duck*(.92+.08*Math.min(1,knead.effort));
    const timbre=nap.active||s.doze>.45?2:knead.effort>.35||s.gentle&&s.comfort>.64?1:0;
    bed('purr',t,rumble,pan,rumble>.1?.156:.091,timbre);
    bed('sleep',t,nap.phase==='sleep'?(.79-.29*nap.peek)*close:0,pan,.26);
    for(const bg of ['birds','wind','rain']){
       const level=s.outside===bg?(bg==='birds'?.86:.67)*(1-.49*s.curtain)*(1.1-.19*s.focus):0;
       bed(bg,t,level,-.29+.08*Math.sin(t*.31),.30);
    }
    const brush=hand.sweep*(.42+.31*hand.pressure)*close;
    bed('fur',t,brush*(1-.54*hand.against),touchPan,.034);
    bed('ruffle',t,brush*hand.against*1.23,touchPan,.023);
    prev={action:m.action,progress:m.progress,nap:nap.phase,peek:nap.peek,
       belly:m.belly,down:m.down,sit:m.sit,loaf:m.loaf,curl:m.curl,bow:m.bow,
       playing,hunt:hunt.phase,vx:hunt.velocity.x,flutter:hunt.flutter,hand:hand.live,sniff:Math.max(act.sniff,closeUp.sniff||0),lickHand:closeUp.lick,peekHand:closeUp.peek,stretch:closeUp.stretch,noseAt:s.noseAt,
       eating,kind:meal.kind,dishPhase:meal.phase,scent:meal.scent,swallow:meal.swallow,lick:meal.lick};
    return !busy?jaw(t):playing&&voice?.name==='pip'?jaw(t)*.51:0;
 }
 return {toggle,tick,hello,windowSound,breath,reply:()=>say('reply',ctx.currentTime,.79,1.25),get enabled(){return on;}};
}

// Sound defaults on. A saved mute also skips the audio download.
function connectCatSound(button,toast,canGreet){
 const key='mikan.muted';
 let ctx=null,mixer=null,pending=null,wanted=true,greet=true,visible=!document.hidden;
 try{wanted=localStorage.getItem(key)!=='1';}catch{}
 function refresh(){
    if(!mixer)return;
    const playing=wanted&&visible&&!document.hidden&&ctx.state==='running';
    mixer.toggle(playing);
    if(playing&&greet){
       greet=false;
       if(canGreet())mixer.hello();
    }
 }
 // Some browsers only unlock Web Audio inside a trusted input event.
 function unlock(event){
    if(!wanted||!ctx||ctx.state==='running'||button.contains(event.target))return;
    ctx.resume().then(refresh).catch(()=>{});
 }
 async function start(){
    button.setAttribute('aria-pressed',String(wanted));
    if(!wanted){refresh();return;}
    try{
       if(!ctx){
          ctx=new (window.AudioContext||window.webkitAudioContext)();
          ctx.onstatechange=refresh;
       }
       if(ctx.state!=='running')ctx.resume().then(refresh).catch(()=>{});
       if(!pending){
          button.setAttribute('aria-busy','true');
          pending=loadCatSound().then(bytes=>ctx.decodeAudioData(bytes))
             .then(data=>createCatAudio(ctx,data));
       }
       mixer=await pending;
       refresh();
    }catch{
       pending=null;
       if(!wanted)return;
       wanted=false;refresh();button.setAttribute('aria-pressed','false');
       toast('暂时听不到橘子，再点喇叭试试',3);
    }finally{button.removeAttribute('aria-busy');}
 }
 button.onclick=()=>{
    wanted=!wanted;greet=wanted;
    try{localStorage.setItem(key,wanted?'0':'1');}catch{}
    toast(wanted?'声音已开启，试试「唤橘子」':'声音已关闭');
    start();
 };
 for(const event of ['pointerdown','pointerup','touchend','keydown','click'])
    document.addEventListener(event,unlock,{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{visible=!document.hidden;refresh();});
 window.addEventListener('pagehide',()=>{visible=false;refresh();});
 window.addEventListener('pageshow',()=>{visible=true;refresh();});
 start();
 return {
   get enabled(){return !!mixer?.enabled;},
   breath(){return mixer?.breath()??null;},
   reply(){mixer?.reply();},
   tick(s){return mixer?.tick(s)||0;},
   windowSound(drape){mixer?.windowSound(drape);}
 };
}

const $=id=>document.getElementById(id), canvas=document.querySelector('canvas');
const makeModule=content=>URL.createObjectURL(new Blob([content],{type:'text/javascript'}));
const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), lerp=(a,b,k)=>a+(b-a)*k;
async function start(){
const familiar=createFamiliarity();
const quality=createBudget(matchMedia('(pointer: coarse)').matches,Math.min(innerWidth,innerHeight)<580,navigator.deviceMemory);
const [T,bytes]=await Promise.all([loadThree(),loadModel()]);
if(T.REVISION!=='180')throw Error('Three.js 版本不匹配');
const textures=Promise.all([coatSrc,roomSrc].map(src=>new T.TextureLoader().loadAsync(src)));


const renderer=new T.WebGLRenderer({canvas,antialias:!quality.mobile,alpha:true,powerPreference:quality.mobile?'default':'high-performance'});
renderer.setClearColor(0,0);
renderer.debug.onShaderError=(gl,p,vs,fs)=>{
  $('loading').textContent='渲染错误 '+gl.getShaderInfoLog(vs)+gl.getShaderInfoLog(fs);
  $('loading').classList.remove('off');
};
const scene=new T.Scene(), eye=new T.OrthographicCamera(-5,5,3,-3,.01,80);
const vec=(...a)=>new T.Vector3(...a);
const cat=new T.Group();scene.add(cat);
// Local GLB subset from model.py + rig.py. The offline copy has no external imports.
const b=bytes.buffer;
const dv=new DataView(b),jsonSize=dv.getUint32(12,true);
const gltf=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+jsonSize)));
const binStart=28+jsonSize;
function attr(id){
  let a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView];
  const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
  const Arr={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  if(v.byteStride&&v.byteStride!==n*Arr.BYTES_PER_ELEMENT)throw Error('模型格式不匹配');
  return new T.BufferAttribute(new Arr(b,binStart+(v.byteOffset||0)+(a.byteOffset||0),n*a.count),n);
}
const uniform=value=>({value});
const image=gltf.images[0],view=gltf.bufferViews[image.bufferView];
const jpg=bytes.subarray(binStart+view.byteOffset,binStart+view.byteOffset+view.byteLength);
const url=URL.createObjectURL(new Blob([jpg],{type:image.mimeType}));
const [[tex,roomTexture],baked]=await Promise.all([textures,new T.TextureLoader().loadAsync(url)]);
roomTexture.flipY=tex.flipY=false;tex.anisotropy=quality.mobile?2:4;
URL.revokeObjectURL(url);
baked.flipY=false;baked.anisotropy=8;
const motion=createMotion(T,gltf,attr),knead=createKnead(T,motion);
const touchRig=createTouchRig(T,motion,knead);
const sceneParams={sky:uniform(vec()),toes:uniform(touchRig.toe),scrub:uniform(vec()),gape:uniform(0),rig:uniform(motion.palette),tailFreedom:uniform(1),clockT:uniform(0),blink:uniform(0),relax:uniform(0),look:uniform(new T.Vector2()),atlas:uniform(tex),coat:uniform(baked),
   windowMap:uniform(roomTexture),nudge:uniform(vec()),coatActive:uniform(false),contentment:uniform(0),respiration:uniform(.5),
   lidOffset:uniform(0),velvet:uniform(.78),framePixels:uniform(1),follicles:uniform(null),pupil:uniform(6.76),day:uniform(0),reflection:uniform(new T.Vector2()),tingle:uniform(0),sniff:uniform(0),earTurn:uniform(new T.Vector2()),
   pose:uniform(new T.Matrix3()),contact:uniform(vec(0,0,0)),touched:uniform(0),swish:uniform(0)};
// Match the visible blanket to the ground contacts, including portrait views.
// The background is drawn before the cat, with no depth writes.
const roomParams={sky:sceneParams.sky,clockT:sceneParams.clockT,loft:uniform(0),padCenters:uniform([vec(),vec()]),paws:uniform(0),dents:uniform(knead.marks),pads:uniform(touchRig.loads),imageMap:uniform(roomTexture),windowLight:sceneParams.day,horizon:uniform(.606),aspect:uniform(1)};
const roomShader=`varying vec2 st;
 uniform sampler2D imageMap;
 uniform float windowLight,horizon,aspect,paws,clockT;
 uniform vec3 sky;
 vec3 throughWindow(vec3 c,vec2 p,vec2 st){
   float outside=(1.-smoothstep(.38,.61,p.y))*(1.-smoothstep(.57,.87,p.x));
   float glow=dot(c,vec3(.29,.61,.10));
   float lamp=exp(-dot((p-vec2(.84,.37))*vec2(3.5,2.),(p-vec2(.84,.37))*vec2(3.5,2.)));
   vec3 amber=c*vec3(1.056,.709,.527)+vec3(.075,.017,.045);
   amber+=outside*glow*glow*vec3(.06,.036,.091);
   vec3 night=mix(c*vec3(.48,.431,.483)+vec3(.046,.046,.108),
                  vec3(.023,.061,.15)+vec3(.124,.222,.354)*glow*glow,outside);
   night+=lamp*c*vec3(.43,.236,.092);
   // Bright patches between leaves become cool bokeh with small amber lights.
   night+=smoothstep(.83,1.,glow)*outside*vec3(.316,.238,.104);
   c=mix(c,amber,sky.x);c=mix(c,night,sky.y);
   if(sky.y>.015&&outside>.0){
     for(int i=0;i<9;i++){
       float id=float(i),t=clockT*.32+id*2.38;
       vec2 q=p-vec2(.131+fract(.397*id)*.481+.025*sin(t),.074+fract(.768*id)*.297+.037*cos(t*.84));
       q.x*=1.777;
       float pulse=.46+.39*sin(t*4.38+id*.85);
       float fog=exp(-dot(q,q)*3360.)*.55+exp(-dot(q,q)*65240.);
       c+=vec3(1.,.93,.54)*pulse*fog*sky.y*outside;
     }
   }
   // Linen moves across the panes. The hem ends at the window seat.
   float sway=.0067*sin(clockT*1.32+st.y*3.17)*sky.z;
   float edge=.488*sky.z-.034-.029*sin(st.y*5.3)+sway;
   float cloth=(1.-smoothstep(edge-.009,edge+.009,st.x))*(1.-smoothstep(.551,.603,p.y));
   float u=(st.x-edge)*min(1.91,aspect)*74.+.54*sin(p.y*7.8);
   float fold=.885+.104*sin(u)+.038*cos(2.*u-.63)+.024*sin(3.*u-.78);
   float stitch=.043*cos(st.x*1621.)+.021*cos(p.y*1688.);
   vec3 linen=mix(vec3(.992,.864,.717),vec3(.223,.269,.415),sky.y);
   linen*=fold+stitch+.125*exp(-pow(abs(st.x-edge+.014)*185.,2.));
   c=mix(c,linen,cloth*.77*sky.z*(1.-paws));
   return c*(1.-sky.z*vec3(.16,.128,.096));
 }
 vec4 roomColor(vec2 st){
   float s=horizon*.39/(.61*(1.-horizon));
   float y=st.y/(s+(1.-s)*st.y);
   // Keep the knit in focus as the camera looks down on a curled cat.
   float rug=(st.y-horizon)/(1.-horizon);
   y=mix(y,.61+.39*rug,smoothstep(0.,.49,rug)*(1.-smoothstep(.36,.58,horizon))*.88);
   vec2 uv=vec2(.5+(st.x-.5)*min(1.,aspect/1.777),.61+(y-.61)*min(1.,1.777/aspect));
   // Move from the complete window to the in-focus yarn in front of the
   // paws. Keep the thread aspect ratio as the shot becomes a macro.
   vec2 closeUV=vec2(.422,.78)+(st-.5)*vec2(min(.74,.388*aspect/1.777),.388);
   uv=mix(uv,closeUV,paws);
   vec3 c=texture2D(imageMap,uv).rgb;
   if(sky.x+sky.y+sky.z>.0001)c=throughWindow(c,uv,st);
   return vec4(c*windowLight,windowLight);
 }`;
const blanket=makeBlanket(T,scene,roomParams,roomShader),rug=makeBlanket(T,scene,roomParams,roomShader,true);
const backdrop=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 depthTest:false,depthWrite:false,uniforms:roomParams,
 vertexShader:'varying vec2 st;void main(){st=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,1.,1.);}',
 fragmentShader:roomShader+'void main(){gl_FragColor=roomColor(st);}'
}));
backdrop.frustumCulled=false;backdrop.renderOrder=-10;scene.add(backdrop);
const opts={uniforms:sceneParams,vertexShader:vert,fragmentShader:frag};
let target,updateMouth,coatLayer,pelt,hairBlades,allBlades;
let seed=108;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function strands(geo,count){
 const {position,normal,uv,cavity,bones4,mix4}=geo.attributes;
 const joints=new Uint8Array(count*4),values=new Float32Array(count*4);
 const blend=new Float32Array(motion.world.length),touched=new Uint8Array(12);
 const top=new Uint8Array(4),power=new Float32Array(4);
 // Interpolate the three root vertices. Weight all points on a hair equally
 // to keep its length stable on a bent elbow or turning shoulder.
 function rootWeights(k,weights){
   let n=0;
   for(let j=0;j<3;j++){
     const start=idx[k+j]*4;
     for(let v=start;v<start+4;v++){
       const score=mix4.array[v]*weights[j];if(!score)break;
       const id=bones4.array[v];
       if(!blend[id])touched[n++]=id;
       blend[id]+=score;
     }
   }
   power.fill(0);
   for(let j=0;j<n;j++){
     const id=touched[j],score=blend[id];blend[id]=0;
     if(score<=power[3])continue;
     let a=3;
     while(a>0&&score>power[a-1]){power[a]=power[a-1];top[a]=top[a-1];a--;}
     power[a]=score;top[a]=id;
   }
   const sum=power[0]+power[1]+power[2]+power[3];
   for(let j=0;j<4;j++)power[j]/=sum;
 }
 const idx=geo.index.array;
 const xyz=new Float32Array(3*count),ns=new Float32Array(3*count),delta=new Float32Array(3*count);
 const coords=new Float32Array(2*count),mandible=new Float32Array(count);
 const anchors=new Float32Array(count*3),bary=new Uint16Array(count*2);
 const occ=new Float32Array(count),tones=new Float32Array(count),widths=new Float32Array(count);
 let used=0;
 const point=vec(),norm=vec(),a=vec(),tmp=vec(),dir=vec();
 // Cumulative weights use triangle area so retopology does not change coat density.
 const cdf=new Float32Array(idx.length/3);
 let total=0;
 for(let f=0;f<cdf.length;f++){
    const k=f*3;
    a.fromBufferAttribute(position,idx[k]);
    tmp.fromBufferAttribute(position,idx[k+1]).sub(a);
    dir.fromBufferAttribute(position,idx[k+2]).sub(a);
    const tuftZone=a.z>2.25&&a.y>3.18&&a.y<3.97;
    total+=tmp.cross(dir).length()*(tuftZone?6.36:a.y>3.96?4.48:a.y>3.?3.12:1);
    cdf[f]=total;
 }
 for(let i=0;i<count;i++){
   const location=rand()*total;
   let l=0,h=cdf.length-1;
   while(l<h){const m=(l+h)>>>1;if(cdf[m]<location)l=m+1;else h=m;}
   const k=l*3;
   const x=rand(),y=rand(),weights=[1-Math.sqrt(x),Math.sqrt(x)*(1-y),Math.sqrt(x)*y];
   point.set(0,0,0);norm.set(0,0,0);
   let u=0,v=0,ao=0;
   for(let j=0;j<3;j++){
     const ii=idx[k+j], w=weights[j];
     point.addScaledVector(tmp.fromBufferAttribute(position,ii),w);
     norm.addScaledVector(tmp.fromBufferAttribute(normal,ii),w);
     u+=uv.getX(ii)*w;v+=uv.getY(ii)*w;ao+=cavity.getX(ii)*w;
   }
   norm.normalize();
   const {x:X,y:H,z:Z}=point,ax=Math.abs(X),side=Math.sign(X);
   const facial=Z>2.14&&H>2.94,ear=H>3.97&&ax>.29;
   if(H<.037)continue;
   const eyeDist=((ax-.271)/.135)**2+((H-3.706-(ax-.27)*.15)/.097)**2;
   if(Z>2.48&&eyeDist<1.1||Z>2.82&&(ax/.123)**2+((H-3.455)/.093)**2<1)continue;
   const inner=Z>2.49&&ax<.49&&H<3.86&&H>3.13;
   const tuft=ear&&norm.z>.3&&Z>2.115&&H<4.42&&rand()<.212;
   const ruff=H>2.31&&H<3.22&&Z>1.73;
   const belly=H>1.31&&H<2.06&&Math.abs(Z)<1.41&&ax<.53;
   const cheek=inner&&ax>.149&&ax<.49&&H<3.70&&H>3.26;
   // Irregular fans converge towards a shared tip; sparse fine hairs
   // catch the window above the mass of each lock. Preserve the eye rim.
   const soft=ruff||cheek&&eyeDist>1.46;
   const fan=soft?Math.sin(40*X+9*Z+3*Math.sin(17*H+11*Z)):0;
   const band=soft?Math.cos(48*H+13*Z-6*X+fan*1.26):0;
   const length=belly?.097:tuft?.128:ear?.026:cheek?.039:inner?.016:ruff?.107:facial?.043:H<.48?.025:.078;
   const rank=rand(),guard=rank>.79&&!inner,fly=rank>.985&&!tuft&&!inner;
   const scale=(fly?1.63:guard?1.21:.87)*(soft?1+.21*band+.12*fan+(rank>.951?.31:0):1);
   const len=scale*length*(.51+rand()*.68)*(.98+.155*Math.sin(46*X+30*H-35*Z));
   const tone=(facial?.803:.725)+rand()*(facial?.303:.428)+(guard?.082:0)+(tuft?.094:0);
   coatGrain(point,norm,dir,tuft);
   if(cheek){
     dir.y+=.12*Math.sin(81*H-11*Z+.82*X)+.086*Math.sin(41*X+53*H);
     dir.z+=.08*Math.sin(69*H-11*X);
   }
   // Nearby roots converge in small tufts, with a finer independent
   // flutter. This stays locked to the coat as the limbs move.
   dir.x+=.114*Math.sin(25*X+7*H-13*Z)+.32*(rand()-.5);
   dir.y+=.098*Math.cos(-11*Z-8*X+25*H)+.32*(rand()-.5);
   if(!facial)dir.y+=.13*Math.sin(62*H-26*Z+23*X);
   if(soft){
     dir.x+=ruff?.44*fan+.27*X:.14*band*side;
     dir.y+=cheek?.27*band-.12:.17*fan;
     dir.z+=.21*band+.18*fan;
   }
   if(tuft){dir.y+=.32;dir.x-=side*.35;}
   dir.z+=.34*(rand()-.5);
   dir.addScaledVector(norm,-dir.dot(norm)).normalize().multiplyScalar(len*.93)
      .addScaledVector(norm,len*((tuft?.52:inner?.22:fly?.60:guard?.43:.21+rand()*.23)+(soft?.062+.053*fan:0)));
   const width=(.00132+rand()*.00134)*(guard?.81:1)*(facial?.68:1)*(soft?.86:1);
   const jaw=H<lipHeight(X)?jawAmount(X,H,Z):0;
   rootWeights(k,weights);
   const b=used*3;
   joints.set(top,4*used);values.set(power,4*used);
   anchors[b]=idx[k];anchors[b+1]=idx[k+1];anchors[b+2]=idx[k+2];
   bary[2*used]=Math.floor(65535*weights[0]);bary[2*used+1]=Math.floor(65535*weights[1]);
   point.toArray(xyz,b);norm.toArray(ns,b);coords[2*used]=u;coords[2*used+1]=v;
   mandible[used]=jaw;occ[used]=ao;tones[used]=tone;widths[used]=width;
   dir.toArray(delta,b);used++;
 }
 // One record per root. Every strand shares a tapered, gently bowed blade.
 const g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-.65,.51,0,.65,.51,0,0,1,0],3));
 g.setIndex([0,1,2,2,1,3,2,3,4]);g.instanceCount=used;
 for(const [key,val,size] of [['rootPoint',xyz,3],['normal',ns,3],['uv',coords,2],['lean',delta,3],['hairRadius',widths,1],['cavity',occ,1],['seedTone',tones,1],['mandible',mandible,1],['bones4',joints,4],['mix4',values,4],['anchors',anchors,3],['bary',bary,2]]){
   g.setAttribute(key,new T.InstancedBufferAttribute(val.subarray(0,used*size),size,key==='bary'));
 }
 return g;
}

for(const node of gltf.nodes){
  if(node.mesh==null)continue;
  const p=gltf.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
  // COLOR_0 carries the static GLB iris. Live eyes calculate colour from lid and gaze.
  for(const [k,name] of Object.entries({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',_CAVITY:'cavity',JOINTS_0:'bones4',WEIGHTS_0:'mix4'})){
    if(k in p.attributes)g.setAttribute(name,attr(p.attributes[k]));
  }
  g.setIndex(attr(p.indices));
  if(node.name==='Eyes'){
    cat.add(new T.Mesh(g,new T.ShaderMaterial({...opts,defines:{EYES:1}})));
    continue;
  }
  if(node.name==='Whiskers'){
    const {strips,map}=whiskerStrips(T,g);
    sceneParams.follicles.value=map;
    const ivory=new T.ShaderMaterial({...opts,defines:{WHISKER:1},side:T.DoubleSide,transparent:true,depthWrite:false});
    ivory.forceSinglePass=true;
    const whiskers=new T.Mesh(strips,ivory);whiskers.renderOrder=2;cat.add(whiskers);
    continue;
  }
  for(const key of ['_FUR_SIT','_FUR_DOWN','_FUR_LOAF','_FUR_CURL']){
    g.setAttribute(key,attr(p.attributes[key]));
  }
  const lipEdges=splitLips(T,g);
  pelt=createFit(T,g);
  sceneParams.coatPoses=uniform(pelt.texture);
  sceneParams.downNoise=uniform(createDownNoise(T));
  sceneParams.fitMix=uniform(pelt.weights);
  coatLayer=createCoatLayer(T,g);
  sceneParams.coatField=uniform(coatLayer.texture);
  sceneParams.coatMin=uniform(coatLayer.lo);sceneParams.coatMax=uniform(coatLayer.hi);
  const grain=new Float32Array(g.attributes.position.count*3);
  const root=vec(),surface=vec(),strand=vec();
  for(let i=0;i<g.attributes.position.count;i++){
    root.fromBufferAttribute(g.attributes.position,i);surface.fromBufferAttribute(g.attributes.normal,i);
    coatGrain(root,surface,strand).projectOnPlane(surface).normalize().toArray(grain,3*i);
  }
  g.setAttribute('grain',new T.BufferAttribute(grain,3));
  updateMouth=createMouth(T,cat,lipEdges,sceneParams,motion.palette[motion.index.head]);
  target=new T.Mesh(g,new T.ShaderMaterial(opts));
  cat.add(target);
  const hairMat=new T.ShaderMaterial({...opts,defines:{HAIRS:1},side:T.DoubleSide,transparent:true,depthWrite:false});
  hairMat.forceSinglePass=true;
  hairBlades=strands(g,quality.roots);allBlades=hairBlades.instanceCount;
  const fur=new T.Mesh(hairBlades,hairMat);
  fur.renderOrder=1;cat.add(fur);
}
// Culling would otherwise use the unposed bounds when the camera follows the head.
for(const mesh of cat.children)mesh.frustumCulled=false;
// Contact shadows in the same coordinate system as paws and tail.
function shadow(x,z,w,h,opacity,onPaw=false) {
 const s=new T.Mesh(new T.PlaneGeometry(w,h,onPaw?22:1,onPaw?24:1),new T.ShaderMaterial({transparent:true,depthWrite:false,
   uniforms:{amount:uniform(opacity),dents:roomParams.dents,pads:roomParams.pads},
   vertexShader:(onPaw?blanketSurface:'')+`
      varying vec2 st;
      void main(){
         st=uv;
         vec4 p=modelMatrix*vec4(position,1.);
         ${onPaw?'p.y+=blanketY(p.xz)+.002;':''}
         gl_Position=projectionMatrix*viewMatrix*p;
      }`,
   fragmentShader:'varying vec2 st;uniform float amount;void main(){vec2 p=(st-.5)*2.;gl_FragColor=vec4(.20,.076,.022,amount*pow(max(0.,1.-dot(p,p)),2.5));}'}));
 s.position.set(x,.002,z);s.rotation.x=-Math.PI/2;cat.add(s);
 return s;
}
const contacts=[];
function pad(name,w,h,height,strength){
  contacts.push({id:motion.index[name],mesh:shadow(0,0,w,h,0,name.includes('paw.')||name.startsWith('forearm.')),height,strength});
}
for(const side of ['R','L']){
 for(const name of ['paw.','hind_paw.']){
   pad(name+side,.69,.91,.153,.75);pad(name+side,1.37,1.52,.178,.32);
 }
 pad('forearm.'+side,1.03,2.27,.29,.39);
 pad('ankle.'+side,1.3,1.63,.3,.3);
}
for(const part of ['pelvis','waist','ribs','chest']){
 pad(part,2.67,2.87,1,.42);
}
pad('head',1.84,2.,.73,.49);
for(const i of [2,4,6,8])pad('tail0'+i,1.48,1.51,.24,.47);
const softShadow=shadow(0,.07,4.1,7.9,.18);
function ground(){
 blanket.visible=knead.active&&sceneParams.day.value>.01;
 rug.visible=!knead.active&&touchRig.loaded&&sceneParams.day.value>.01;
 const {sit,down,belly,curl,world}=motion;
 if(blanket.visible){
    roomParams.loft.value=knead.effort;
    for(let i=0;i<2;i++){
       const b=world[motion.index[i?'paw.L':'paw.R']].elements;
       roomParams.padCenters.value[i].set(b[12],b[14]+.014,b[13]-.154);
    }
 }
 softShadow.position.set(-.23*belly,.002,.07+.24*sit);
 softShadow.scale.x=1+.26*curl;
 softShadow.scale.y=1-.277*sit-.365*curl;
 softShadow.material.uniforms.amount.value=.17+.1*down+.08*curl;
 for(const {mesh,id,height,strength} of contacts){
    const m=world[id].elements;
    const distance=Math.max(0,m[13]-height);
    mesh.position.set(m[12],.002,m[14]);
    mesh.scale.setScalar(1+distance*.35);
    const fade=strength*Math.exp(-distance*(height>.6?1.57:height<.16?10.2:3.7));
    mesh.material.uniforms.amount.value=fade;
    mesh.visible=fade>.015;
 }
}
// A second geometry follows the deformed mesh for precise pointer hits.
// This is updated only on demand, never during idle rendering.
const hitGeo=target.geometry.clone(),base=target.geometry.getAttribute("position"),posed=hitGeo.getAttribute("position");
const pickMesh=new T.Mesh(hitGeo,target.material);
const centerNeck=vec(0,3.40,2.02), pt=vec(), tmp=vec(),track=[];
for(let i=0;i<base.count;i++){
 let k=T.MathUtils.smoothstep(base.getY(i),2.48,3.46)*T.MathUtils.smoothstep(base.getZ(i),.85,1.99);
 const oral=T.MathUtils.smoothstep(base.getZ(i),2.55,2.74)*(1-T.MathUtils.smoothstep(Math.abs(base.getX(i)),.30,.44))*T.MathUtils.smoothstep(base.getY(i),2.94,3.179);
 k+=oral*(1-k);
 if(k>0||base.getZ(i)<-3.18)track.push([i,k,T.MathUtils.smoothstep(-base.getZ(i),3.18,3.96)]);
}
hitGeo.boundingSphere=new T.Sphere(vec(0,2,0),6.);
const toeVertices=[];
for(let i=0;i<base.count;i++)if(base.getZ(i)>.91&&base.getY(i)<.336)toeVertices.push(i);
function updateHit(){
 const t=sceneParams.clockT.value,swish=sceneParams.swish.value;
 posed.array.set(base.array);
 coatLayer.deformHit(posed.array);
 const freedom=sceneParams.tailFreedom.value;
 const dx=.19*(.78*Math.sin(t*1.24)+swish),dy=.092*(.67*Math.sin(t*1.45+.35)+swish);
 for(const [i,k,tail] of track){
  pt.fromBufferAttribute(posed,i);
  if(tail>0){posed.setXYZ(i,pt.x+dx*tail*freedom,pt.y+dy*tail*freedom,pt.z);continue;}
  if(sceneParams.gape.value)swingJaw(pt,sceneParams.gape.value*hitGeo.attributes.mandible.getX(i));
  if(pt.y>3.92){
    const s=Math.sign(pt.x),ear=T.MathUtils.smoothstep(pt.y,3.92,4.49)*T.MathUtils.smoothstep(Math.abs(pt.x),.19,.41);
    const flick=Math.max(0,Math.sin(t*1.4+s*7))**78*.032+(s*sceneParams.contact.value.x>=0?sceneParams.tingle.value*.119:0);
    const listen=s<0?sceneParams.earTurn.value.x:sceneParams.earTurn.value.y;
    pt.x+=s*ear*(.052*sceneParams.relax.value+flick+.063*sceneParams.gape.value+.29*listen);
    pt.y-=ear*(.033*sceneParams.relax.value+flick*.45+.051*sceneParams.gape.value+.195*listen);
    pt.z+=ear*(.017*Math.sin(t*2+s)-.85*flick-.38*listen);
  }
  tmp.copy(pt).sub(centerNeck).applyMatrix3(sceneParams.pose.value).add(centerNeck).add(sceneParams.nudge.value);
  pt.lerp(tmp,k);posed.setXYZ(i,pt.x,pt.y,pt.z);
 }
 if(touchRig.toe.lengthSq()>0)flexToes(posed.array,toeVertices,touchRig.toe);
 skinPoints(posed.array,hitGeo.attributes.bones4.array,hitGeo.attributes.mix4.array,motion.palette);
 pelt.displace(posed.array);
}

const strokeForce=vec();
const nearCat=createCloseness(),pulsePad=createPulse($('haptic'));
const temper=createTemper(),life=createLife(),pupilWidth=createFocus(),attention=createAttention(familiar);
// Keep the toy on a shallow arc within reach of both wrists. Invert the
// orthographic projection on that arc so a fingertip stays over the pom.
const hunt=createHunt(T,motion);
let drawToy=null,toyFinger=null;
const playAuto=$('playAuto'),playNote=$('playNote'),wandButton=$('wand');
const toyKeys=new Set(),toyFocus=vec();
const setText=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
function playUI(){
 const busy=hunt.phase,high=hunt.pom.y>2.29;
 const line={
    enter:'橘子看到羽毛了…',wind:'它盯紧了…',leap:'现在抽走！',
    caught:'抓到啦！',miss:'扑空了，再来一次',roll:hunt.tug.length()>.057?'抱得好紧！':'抓稳了，轻轻拉一拉',
    loose:'它要松开爪子了',reset:'再晃一晃羽毛'
 };
 const watch=hunt.auto?'自动逗猫中 · 拖动即可接手':high?'太高啦，往毯子上放低一点':
     hunt.aiming?'停一停，等它扑过来':temper.miss>.38?'还想再扑一次，晃晃羽毛':temper.fatigue>.63?'橘子玩累了，收起逗猫棒让它歇歇':'拖动羽毛，停一下引它扑过来';
 setText(playNote,line[busy]||watch);setText($('caught'),String(hunt.catches));
 if(playAuto.getAttribute('aria-pressed')!==String(hunt.auto)){
    playAuto.setAttribute('aria-pressed',hunt.auto);
    setText(playAuto.querySelector('span'),hunt.auto?'暂停自动':'自动逗猫');
 }
}
function resetToyInput(){
 toyKeys.clear();
 if(toyFinger!==null&&canvas.hasPointerCapture(toyFinger))canvas.releasePointerCapture(toyFinger);
 toyFinger=null;
}
function leaveHunt(){
 if(!hunt.active)return;
 if(hunt.tries>0)familiar.learn('play',nowT);
 resetToyInput();hunt.end();
 $('playPanel').classList.add('off');document.body.classList.remove('playing');
 wandButton.setAttribute('aria-pressed','false');
 $('help').textContent='摸摸它，陪它歇一会儿';
 canvas.setAttribute('aria-label',restLabel);
 life.interrupt(24);
}
const restLabel=canvas.getAttribute('aria-label');
function finishHunt(){
 leaveHunt();change('natural',true);temper.finishPlay(life.automatic,hunt.tries);canvas.focus({preventScroll:true});
}
wandButton.onclick=()=>{
 if(hunt.active){finishHunt();return;}
 if(fingers.size||hand.live&&!teaching)return;
 perform('down');prepare=0;
 if(!drawToy)drawToy=makeFeather(T,scene,shadow);
 hunt.start();
 $('playPanel').classList.remove('off');document.body.classList.add('playing');
 wandButton.setAttribute('aria-pressed','true');
 canvas.setAttribute('aria-label','拖动控制羽毛，方向键移动，空格轻晃，T 或 Esc 收起逗猫棒');
 reveal=0;$('status').style.opacity=0;
 playUI();canvas.focus({preventScroll:true});
};
playAuto.onclick=()=>{hunt.toggle();playUI();canvas.focus({preventScroll:true});};
$('finish').onclick=finishHunt;
function toyPoint(e){
 const {left,right,top,bottom,position}=eye;
 const u=e.clientX/innerWidth,v=e.clientY/innerHeight;
 const lateral=lerp(left,right,u)+across.dot(position);
 const vertical=lerp(top,bottom,v)+up.dot(position);
 // During the camera's approach a tap still places the lure on the
 // corresponding side, without projecting a point behind the camera.
 if(hunt.stage<.85||hunt.phase==='enter'){
    hunt.aim((u-.5)*4.24,(.896-v)*4.2);return;
 }
 let lo=-1.96,hi=1.96;
 for(let i=0;i<14;i++){
    const x=.5*(lo+hi);
    if(x*across.x+hunt.range(x)*across.z<lateral)lo=x;else hi=x;
 }
 const x=(lo+hi)*.5;
 hunt.aim(x,(vertical-x*up.x-hunt.range(x)*up.z)/up.y);
}
function toyInput(dt){
 if(toyKeys.size){
    const x=Number(toyKeys.has('ArrowRight'))-Number(toyKeys.has('ArrowLeft'));
    const y=Number(toyKeys.has('ArrowUp'))-Number(toyKeys.has('ArrowDown'));
    hunt.aim(hunt.target.x+dt*4.82*x,hunt.target.y+dt*4.2*y);
 }
}
function toyCamera(dt){
 const phone=clamp((1.21-eye.aspect)/.77,0,1);
 const close=hunt.roll;
 yawGoal=near(yaw,lerp(.797-.636*phone,1.261-.803*phone,close));
 tiltGoal=lerp(.233+.311*phone,.381+.219*phone,close);
 focusGoal=0;
}
const meal=createMeal(T,motion),dishes=[...document.querySelectorAll('[data-dish]')];
let table=null;
function syncMeal(){
 const water=meal.kind==='water',treat=meal.kind==='treat';
 for(const button of dishes){
    const pressed=String((meal.next||meal.kind)===button.dataset.dish);
    if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
 }
 const note=meal.phase==='ready'?'等橘子趴好…':meal.phase==='switch'?'换个口味':
    meal.phase==='sniff'?'先凑近闻一闻':meal.phase==='lift'||meal.phase==='done'?'舔舔嘴巴，吃好啦':
    water?'看舌尖碰到水时的小波纹':treat?'拖动猫条，橘子会跟过来':'咔嚓，咔嚓…';
 setText($('mealNote'),water&&note.includes('吃好')?'喝好了，舔舔嘴巴':note);
}
function putAway(after=false){
 if(!meal.active)return;
 const full=meal.bite>0;
 if(meal.pointer!==null&&canvas.hasPointerCapture(meal.pointer))canvas.releasePointerCapture(meal.pointer);
 meal.end();document.body.classList.remove('dining');$('mealPanel').classList.add('off');
 $('feed').setAttribute('aria-pressed','false');canvas.setAttribute('aria-label',restLabel);
 if(after){
    change('natural',true);life.interrupt(24);
    if(full)temper.meal(meal.kind,life.automatic);
    canvas.focus({preventScroll:true});
 }
}
$('feed').onclick=()=>{
 if(meal.active){putAway(true);return;}
 if(fingers.size||hand.live&&!teaching)return;
 perform('down');prepare=0;
 if(!table)table=makeTable(T,scene,shadow,sceneParams);
 meal.begin('kibble');document.body.classList.add('dining');
 $('feed').setAttribute('aria-pressed','true');$('mealPanel').classList.remove('off');
 canvas.setAttribute('aria-label','按 1、2、3 喂猫粮、水或猫条。拖动或用方向键移动猫条，Esc 收好');
 canvas.focus({preventScroll:true});reveal=0;$('status').style.opacity=0;syncMeal();
};
for(const button of dishes)button.onclick=()=>{
 meal.select(button.dataset.dish);syncMeal();canvas.focus({preventScroll:true});
};
$('clearMeal').onclick=()=>putAway(true);
function mealPoint(e){
 const u=e.clientX/innerWidth,v=e.clientY/innerHeight;
 const lateral=lerp(eye.left,eye.right,u)+across.dot(eye.position);
 const vertical=lerp(eye.top,eye.bottom,v)+up.dot(eye.position);
 const x=clamp((lateral-3.407*across.z)/Math.max(.28,across.x),-.51,.51);
 meal.point(x,(vertical-x*up.x-3.407*up.z)/up.y);
}
const nap=createNap(motion),napButton=$('nap');
const napTips={tuck:'看它慢慢收起前爪',nod:'困得点头了…',curl:'找个舒服的姿势',sleep:'轻点让它偷看一眼，长按唤醒',wake:'橘子慢慢醒了'};
let napPhase='';
function showNap(){
  if(nap.phase===napPhase)return;
  napPhase=nap.phase;
  napButton.setAttribute('aria-pressed',nap.active);
  napButton.querySelector('span').textContent=nap.active?'唤醒':'小憩';
  napButton.title=nap.active?'轻轻叫醒橘子':'陪橘子睡一会儿';
  $('help').textContent=napTips[nap.phase]||howTo;
}
napButton.onclick=()=>{
  if(fingers.size||hand.live&&!teaching)return;
  if(nap.active)nap.wake();else perform('nap');
  showNap();
};
const pawsButton=$('paws'),kneadButton=$('knead');
let biscuitView=0,pawView=0,pawZoom=1,roughTime=0,watchFeet=false;
function chooseFeet(on){
 watchFeet=on;
 pawsButton.querySelector('span').textContent=on?'看橘子':'看小爪';
 pawsButton.setAttribute('aria-pressed',on);
 pawsButton.title=on?'回到脸和前爪一起的画面':'近看前爪和毯子';
}
function endKnead(){
 if(!knead.requested)return;
 temper.clear();motion.request('down');life.interrupt(24);automaticAction=false;
}
function syncKnead(){
 const active=knead.requested;
 const playing=active&&motion.action==='knead';
 if(pawsButton.classList.contains('off')===playing){
    pawsButton.classList.toggle('off',!playing);
    if(!playing)chooseFeet(false);
    if(playing)$('help').textContent='摸摸脑袋，听它打呼噜';
    else if(!nap.active&&!teaching&&!attention.busy)$('help').textContent=howTo;
 }
 if(kneadButton.dataset.playing!==String(active)){
    kneadButton.dataset.playing=String(active);
    kneadButton.textContent=active?'歇歇':'踩奶';
    kneadButton.title=active?'让橘子歇一会儿':'看橘子踩奶';
 }
}
pawsButton.onclick=()=>{
 if(!knead.requested||motion.action!=='knead')return;
 const on=!watchFeet;
 change('natural',true);director='knead';pawZoom=1;chooseFeet(on);
 $('help').textContent=on?'看小爪子把毯子压下去':'摸摸脑袋，听它打呼噜';
};
const meet=$('meet'),invite=$('invite');
let cursor=null,quietSince=-1;
function interruptAttention(){
  if(attention.busy){
    if(!bellyHint)$('help').textContent=howTo;
    reveal=0;$('status').style.opacity=0;
  }
  attention.abort();nearCat.reset();
  cursor=null;lookX=lookY=0;attendAt=-10;
  invite.style.opacity=0;
  meet.setAttribute('aria-pressed','false');
}
let teaching=false,lessonTime=0,lessonView=0,keepClose=false;
const guidePoint=vec(),guideLabel=$('guide').querySelector('span');
const tip=$('fingertip');
const howTo='拖动空处环视 · '+(matchMedia('(pointer: coarse)').matches?'双指缩放':'滚轮缩放');
function stopGuide(){
 if(!teaching)return;
 teaching=false;
 if(hand.live)finishPat(false);
 life.interrupt(24);
 hold=0;tip.style.opacity=0;
 $('guide').setAttribute('aria-pressed','false');guideLabel.textContent='抚摸示范';
 $('help').textContent=bellyHint?'轻轻揉揉肚皮，看看它的小爪子':howTo;
}
$('guide').onclick=()=>{
 if(teaching){stopGuide();return;}
 if(fingers.size||hand.live)return;
 const closePass=viewKey==='fur';
 perform('stand');
 if(closePass)change('fur',true);
 teaching=true;lessonTime=0;reveal=0;$('status').style.opacity=0;
 $('guide').setAttribute('aria-pressed','true');guideLabel.textContent='停止示范';
 $('help').textContent='看橘子的背毛 · 触碰即可接手';
};
// Project onto the current view and go through the usual ray test and brush.
// The moving ring is just a pointer. No animation is baked into the coat.
function teach(dt){
 if(!teaching||!motion.settled||motion.goal!=='stand')return;
 lessonTime+=dt;
 const t=lessonTime;
 const passes=[[.91,3.24,1.17,-1.25,'从肩膀顺着背毛慢慢摸'],
               [4.19,5.86,-1.25,1.17,'反过来摸，看看竖起的毛尖'],
               [6.93,9.13,1.17,-1.25,'轻轻顺一遍，看看毛尖回落']];
 const pass=passes.find(a=>t>=a[0]&&t<a[1]);
 if(!pass){
    if(hand.live){
      finishPat(true);life.interrupt(23);tip.style.opacity=0;
      $('help').textContent='松开手，等背毛慢慢恢复';
    }
    if(t>=10.17)stopGuide();
    return;
 }
 const [start,end,z0,z1,caption]=pass;
 if(!hand.live)$('help').textContent=caption;
 const q=(t-start)/(end-start);
 const z=lerp(z0,z1,.28*q+.72*touchEase(q));
 guidePoint.set(.525,3.047+z*.051+.115*z*z,z).project(eye);
 const x=(1+guidePoint.x)*.5*innerWidth,y=(1-guidePoint.y)*.5*innerHeight;
 const hit=pick({clientX:x,clientY:y});
 if(hit){
    pat(hit,!hand.live);
    tip.style.transform='translate3d('+x+'px,'+y+'px,0)';tip.style.opacity=1;
 }
}
const affection=createCatResponse(),hand=createStroke(T);
let queuedMove=null,lastZoneMessage=-5;
function finishPat(allow){
 hand.release(!allow);
 const accepted=!teaching&&attention.leave(allow);
 const welcome=allow&&hand.quality>.39&&(teaching||accepted);
 nearCat.release(nowT,accepted&&welcome,life.automatic);
 if(welcome)affection.release(nowT);
 else affection.cancel();
 // Only a player's strokes count towards the spontaneous belly roll.
 life.release(welcome&&!teaching,motion.settled&&motion.goal==='down'&&!nap.active);
}
const ray=new T.Raycaster(),pointer=new T.Vector2(2,2);
let furView=0,furZoom=1,focus=1,focusGoal=1,yaw=.13,yawGoal=.13,tilt=.018,tiltGoal=.018,drag=null,zone='',reveal=0,viewKey='face',spin=false;
let sweet=0,touch=0,rubX=0,scalp=0,under=0,lookX=0,lookY=0,nowT=0,hold=0,blinkAt=2.5;
const sound=connectCatSound($('sound'),toast,()=>!nap.active&&!meal.active&&!hunt.active&&motion.settled);
let easeIn=0,alert=0,flinch=0,flickSide=1;
let earAt=-10,noseAt=-10,strokeAt=-10,attendAt=-10,rest=0,lean=0,bob=0;
let airClock=0,littleLook=0,fixX=0,fixY=0,lidLead=1,lastLid=0;
let glanceAt=1.8,glanceX=0,glanceY=0,slowBlink=false;
const bell=x=>Math.exp(-x*x);
function toast(s,duration=2){
 $('status').textContent=s;$('status').style.opacity=1;reveal=duration;
}
function resize(){
 cursor=null;
 eye.aspect=innerWidth/innerHeight;
 const pixelRatio=quality.ratio(innerWidth,innerHeight,devicePixelRatio);
 hairBlades.instanceCount=quality.count(allBlades);
 canvas.dataset.quality=String(quality.tier);
 renderer.setPixelRatio(pixelRatio);
 renderer.setSize(innerWidth,innerHeight,false);
 sceneParams.framePixels.value=canvas.height;
}
addEventListener('resize',resize);resize();

const views={natural:[.96,.108,0],front:[0,.039,0],side:[Math.PI/2,.036,0],back:[Math.PI,.039,0],face:[.13,.018,1],macro:[.135,.032,1.6],fur:[1.354,.383,0]};
sceneParams.day.value=1;
const near=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a));
function select(key){
 if(!nap.active){
    if(key==='fur')$('help').textContent='慢慢划过背毛，松开看毛尖回落';
    else if(viewKey==='fur')$('help').textContent=howTo;
 }
 viewKey=key;for(const k of Object.keys(views))$(k).setAttribute('aria-pressed',k===key);
}
function rotate(on){spin=on;$('spin').setAttribute('aria-pressed',on);if(on){director='';idleDelay();select('free');}}
const actionButtons=[...document.querySelectorAll('[data-action]')];
function menu(open){
 if(open)interruptAttention();
 $('views').classList.toggle('off',!open);
 $('camera').setAttribute('aria-expanded',open);
}
$('camera').onclick=()=>menu($('views').classList.contains('off'));
addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 if(!$('windowPanel').classList.contains('off')){windowMenu(false);$('lightMenu').focus();return;}
 if(meal.active){putAway(true);return;}
 if(hunt.active){finishHunt();return;}
 if(!$('views').classList.contains('off')){menu(false);$('camera').focus();}
 else if(teaching)stopGuide();
 else if(attention.busy)interruptAttention();
 else if(knead.requested)endKnead();
});
addEventListener('pointerdown',e=>{if(!e.target.closest('footer'))menu(false);});
let director='',automaticAction=false,approach=0,prepare=0;
const fullBody={kind:'',weight:0,travel:0,parked:false};
function idleDelay(seconds=28){temper.clear();interruptAttention();stopGuide();keepClose=false;life.interrupt(seconds);automaticAction=false;}
function perform(key,automatic=false){
 putAway();leaveHunt();
 interruptAttention();stopGuide();keepClose=false;
 nap.cancel();showNap();
 const follow=automatic&&key==='rub'&&director==='walk';
 const steer=!automatic||viewKey==='fur'||viewKey==='face'||viewKey==='macro'||viewKey==='natural'||key==='belly'&&focus>.46;
 if(!automatic){temper.clear();life.queue(key);}
 if(!bellyHint)$('help').textContent=howTo;
 if(steer&&!follow){
    change('natural',true);
    director=['walk','stroll','bow','rub','wash','yawn','knead'].includes(key)?key:'';
 }
 if(follow)director='rub';
 if(follow&&automaticAction&&life.automatic&&!matchMedia('(prefers-reduced-motion: reduce)').matches)nearCat.comeNear(nowT+1.17);
 automaticAction=automatic;
 hold=0;queuedMove=null;hand.release(true);affection.cancel();
 // Let the close-up open out before the first reaching paw leaves the rug.
 prepare=motion.settled&&motion.goal==='stand'?
    (fullBody.parked?.59:director==='bow'?.42:director==='walk'?.19:0):0;
 fullBody.parked=false;
 if(key==='nap'){nap.start(automatic);reveal=0;$('status').style.opacity=0;showNap();}
 else motion.request(key);
 if(automatic){
    if(key==='knead')toast('摸得好舒服，橘子开始踩奶了',2.13);
    if(key==='belly')toast('橘子翻过来给你摸肚皮了',2.35);
    if(key==='walk')toast('橘子朝你走过来了',1.54);
 }
}
$('auto').onclick=()=>{
 interruptAttention();stopGuide();
 const on=!life.automatic;
 temper.clear();life.toggle(on);
 if(!on&&nap.automatic)nap.wake();
 if(!on&&automaticAction&&!nap.active){motion.stop();automaticAction=false;}
 $('auto').setAttribute('aria-pressed',on);
 toast(on?'橘子会自己走动、洗脸和休息':'橘子会等你选动作',1.7);
};
if(matchMedia('(prefers-reduced-motion: reduce)').matches){
 life.toggle(false);$('auto').setAttribute('aria-pressed','false');
}
let shownGoal='stand',bellyHint=false;
for(const button of actionButtons)button.onclick=()=>{
  if(button===kneadButton&&knead.requested){endKnead();return;}
  if(button.dataset.action==='walk'){
     const answer=nearCat.call(nowT,life.automatic&&!nap.active&&!hunt.active&&!meal.active&&!teaching);
     if(answer!=='walk'){
       if(answer==='answer')sound.reply?.();
       toast(answer==='answer'?'嗯？听见啦':'小耳朵转过来了',1.28);
       return;
     }
  }
  perform(button.dataset.action);
};
function change(key,staging=false){
 if(!staging){putAway();leaveHunt();}
 if(!staging){
   if(fullBody.parked)$('help').textContent=howTo;
   idleDelay();fullBody.parked=false;
 }
 director='';
 menu(false);
 affection.cancel();rotate(false);select(key);
 if(key==='fur')furZoom=1;
 const [a,b,c]=views[key];
 yawGoal=near(yaw,a);tiltGoal=b;focusGoal=c;
}
for(const k of Object.keys(views))$(k).onclick=()=>change(k);
$('home').onclick=()=>change('face');
function meetEyes(){
 stopGuide();
 if(fingers.size||hand.live)return;
 if(attention.requested){interruptAttention();return;}
 if(attention.wary){toast('让橘子歇一会儿',1.3);return;}
 if(nap.active){nap.cancel();showNap();motion.request('loaf');}
 const keepDetail=viewKey==='macro';
 change(keepDetail?'macro':'face');
 motion.stop();
 if(motion.goal==='belly'||motion.goal==='bow')motion.request('stand');
 hold=0;queuedMove=null;
 attention.request();
 meet.setAttribute('aria-pressed','true');
 $('status').style.opacity=0;reveal=0;
}
meet.onclick=meetEyes;
$('spin').onclick=()=>rotate(!spin);
const room=createWindow(T,sceneParams.sky.value),drawBell=makeChime(T,scene,sceneParams.sky);
function windowMenu(open){
 if(open)menu(false);
 $('windowPanel').classList.toggle('off',!open);
 $('lightMenu').setAttribute('aria-expanded',open);
}
$('lightMenu').onclick=()=>windowMenu($('windowPanel').classList.contains('off'));
$('closeWindow').onclick=()=>{windowMenu(false);$('lightMenu').focus();};
addEventListener('pointerdown',e=>{if(!e.target.closest('#windowPanel,#lightMenu'))windowMenu(false);});
let outside='';
const outdoors=[...document.querySelectorAll('[data-outside]')];
function outdoorMode(name){
 outside=name;
 for(const b of outdoors)b.setAttribute('aria-pressed',String(b.dataset.outside===name));
}
for(const b of outdoors)b.onclick=()=>{
 outdoorMode(b.dataset.outside);
 if(outside){
    inRoom(true);
    if($('sound').getAttribute('aria-pressed')!=='true')$('sound').click();
 }
 try{localStorage.setItem('mikan.window.audio',outside);}catch{}
};
try{
 const lastSound=localStorage.getItem('mikan.window.audio');
 if(outdoors.some(b=>b.dataset.outside===lastSound))outdoorMode(lastSound);
}catch{}
const times=[...document.querySelectorAll('[data-time]')];
function inRoom(on){
 document.body.classList.toggle('window',on);
 $('roomSwitch').setAttribute('aria-pressed',on);$('roomSwitch').textContent=on?'摄影棚':'回窗边';
 for(const button of times)button.setAttribute('aria-pressed',on&&button.dataset.time===room.mode);
}
function setTime(mode,remember){
 room.choose(mode);inRoom(true);
 if(remember)try{localStorage.setItem('mikan.light',mode);}catch{}
}
let savedTime;
try{savedTime=localStorage.getItem('mikan.light');}catch{}
setTime(savedTime||'sun',false);
for(const button of times)button.onclick=()=>{
 setTime(button.dataset.time,true);windowMenu(false);canvas.focus({preventScroll:true});
};
$('roomSwitch').onclick=()=>{inRoom(!document.body.classList.contains('window'));windowMenu(false);};
$('curtain').onclick=()=>{
 inRoom(true);room.rustle();sound.windowSound(true);windowMenu(false);
 $('curtain').setAttribute('aria-pressed',room.curtain);
 $('curtain').textContent=room.curtain?'打开窗帘':'拉上窗帘';
};
$('bell').onclick=$('chime').onclick=()=>{
 inRoom(true);room.wind();sound.windowSound();windowMenu(false);
};
function pick(e){
 pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);
 ray.setFromCamera(pointer,eye);updateHit();
 const hit=ray.intersectObject(pickMesh,false)[0];
 if(!hit)return null;
 const {a,b,c}=hit.face,pos=i=>vec().fromBufferAttribute(posed,i);
 const w=new T.Triangle(pos(a),pos(b),pos(c)).getBarycoord(hit.point,vec());
 if(!w)return null;
 const at=attr=>vec().fromBufferAttribute(attr,a).multiplyScalar(w.x)
      .addScaledVector(vec().fromBufferAttribute(attr,b),w.y).addScaledVector(vec().fromBufferAttribute(attr,c),w.z);
 return {p:at(base),n:at(hitGeo.attributes.normal).normalize()};
}
function pat(hit,first,event){
 if(!hit)return;
 const {p,n}=hit;
 sceneParams.contact.value.copy(p);
 const face=p.z>1.7&&p.y>3.0;
 const tummy=motion.belly>.45&&Math.abs(p.z)<1.42&&p.y>1.36&&p.y<2.39;
 const z=tummy?'肚皮':face?(p.z>2.957&&Math.abs(p.x)<.125&&Math.abs(p.y-3.45)<.086?'鼻尖':p.y>3.96&&Math.abs(p.x)>.29?'耳朵':p.y<3.34&&p.z>2.36?'下巴':p.y>3.9?'头顶':'脸颊'):p.z<-2.50?'尾巴':p.y<.35?'爪子':p.z>1.79?'胸口':'后背';
 if(nap.active){
   if(first){
      nap.pet(p.x);
      if(nap.phase==='sleep')toast('嗯？是你呀…',1.48);
   }
   hand.point(p,n,z,nowT,first,event);
   zone=z;strokeAt=nowT;hold=.42;rubX=0;
   return;
 }
 if(knead.requested||motion.action==='knead'){
   hand.point(p,n,z,nowT,first,event);
   if(first||zone!==z){
      strokeAt=nowT;
      if(z==='耳朵')earAt=nowT;
      if(z==='鼻尖')noseAt=nowT;
      if(first)toast(z==='爪子'?'小肉垫一张一合':z==='尾巴'?'尾巴轻轻摆了摆':'橘子眯起眼，呼噜声更响了',1.24);
   }
   zone=z;hold=.42;rubX=face?p.x:0;
   return;
 }
 if(first){
   if(!teaching){temper.clear();attention.enter(z,p.x);nearCat.begin(nowT,z,p);}
   motion.stop();automaticAction=false;
   if(director&&director!=='park'){director='';select('free');focusGoal=focus;tiltGoal=tilt;yawGoal=yaw;}
 }
 hand.point(p,n,z,nowT,first,event);
 life.touch(z,first);
 affection.point(p,z,nowT,first,hand.quality);
 rubX=face?p.x:0;
 hold=.42;
 if(first||zone!==z){
   zone=z;strokeAt=nowT;
   if(z==='鼻尖')noseAt=nowT;
   if(z==='耳朵')earAt=nowT;
   if(!teaching&&!attention.wary&&(first||nowT-lastZoneMessage>1.42)){
     lastZoneMessage=nowT;
     toast(({肚皮:'橘子舒服地蜷起了小爪子',鼻尖:'橘子凑过来闻了闻',下巴:'橘子抬起了下巴',头顶:'橘子眯起了眼',脸颊:'橘子蹭了蹭你',耳朵:'耳朵动了一下',爪子:'暖乎乎的小爪子',尾巴:'尾巴轻轻晃了晃',后背:'橘子放松了下来',胸口:'橘子慢慢放松下来'})[zone],1.18);
   }
 }
}
const fingers=new Map();
function span(){
 const [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y);
}
const xy=e=>({x:e.clientX,y:e.clientY});
canvas.onpointerdown=e=>{
 if(meal.active){
    if(meal.kind==='treat'&&meal.pointer===null&&e.button===0){
       meal.pointer=e.pointerId;canvas.setPointerCapture(meal.pointer);mealPoint(e);
    }
    return;
 }
 if(hunt.active){
    if(toyFinger!==null||e.button!==0)return;
    canvas.focus({preventScroll:true});toyFinger=e.pointerId;
    canvas.setPointerCapture(toyFinger);toyPoint(e);return;
 }
 const takeOver=teaching&&lessonView>.7;
 cursor=null;
 stopGuide();
 fingers.set(e.pointerId,xy(e));canvas.setPointerCapture(e.pointerId);rotate(false);
 if(fingers.size>1){if(!watchFeet)director='';finishPat(false);idleDelay();hold=0;queuedMove=null;drag={kind:'pinch',distance:span(),f:focusGoal,zoom:watchFeet?pawZoom:furZoom};return;}
 const hit=pick(e);drag={id:e.pointerId,kind:hit?'pet':'orbit',...xy(e)};
 if(hit){keepClose=takeOver||keepClose;pat(hit,true,e);}else{idleDelay();affection.cancel();}
};
canvas.onpointermove=e=>{
 if(meal.active){if(meal.pointer===e.pointerId)mealPoint(e);return;}
 if(hunt.active){
    if(e.pointerId===toyFinger)toyPoint(e);
    return;
 }
 if(fingers.has(e.pointerId))fingers.set(e.pointerId,xy(e));
 if(drag?.kind==='pinch'){
   if(fingers.size>1){
     const delta=(span()-drag.distance)/190;
     if(watchFeet)pawZoom=clamp(drag.zoom+delta,.74,1.44);
     else if(viewKey==='fur')furZoom=clamp(drag.zoom+delta,.64,1.85);
     else{focusGoal=clamp(drag.f+delta,0,1.6);select('free');}
   }
   return;
 }
 if(drag&&drag.id!==e.pointerId)return;
 if(drag?.kind==='orbit'){
    director='';yawGoal-=(e.clientX-drag.x)*.008;
    tiltGoal=clamp(tiltGoal+(e.clientY-drag.y)*.005,0,1.31);
    drag.x=e.clientX;drag.y=e.clientY;select('free');return;
 }
 if(!drag&&e.pointerType!=='touch'&&!e.buttons&&!teaching&&!spin){
   if(!cursor||Math.hypot(cursor.originX-e.clientX,cursor.originY-e.clientY)>6){
     quietSince=nowT;
     cursor={originX:e.clientX,originY:e.clientY};
   }
   cursor.x=e.clientX;cursor.y=e.clientY;
 }
 attendAt=nowT;
 lookX=2*e.clientX/innerWidth-1;lookY=2*e.clientY/innerHeight-1;
 // At most one deformed-mesh ray test per drawn frame, even on high-rate pointers.
 if(drag?.kind==='pet')queuedMove={clientX:e.clientX,clientY:e.clientY,pressure:e.pressure,pointerType:e.pointerType};
};
function movePat(){
 if(!queuedMove)return;
 const event=queuedMove,hit=pick(event);
 queuedMove=null;
 if(hit)pat(hit,!hand.live,event);
 else if(hand.live){hold=0;finishPat(true);}
}
function release(e){
 if(e.pointerId===meal.pointer){meal.pointer=null;return;}
 if(toyFinger===e.pointerId){toyFinger=null;return;}
 if(!fingers.has(e.pointerId))return;
 if(drag?.kind==='pet'){
   if(e.type==='pointerup'){movePat();if(hand.live)finishPat(true);}
   else{hold=0;queuedMove=null;finishPat(false);interruptAttention();}
 }
 fingers.delete(e.pointerId);if(fingers.size===0)drag=null;
}
canvas.onlostpointercapture=release;canvas.onpointercancel=release;canvas.onpointerup=release;
canvas.onpointerleave=()=>{cursor=null;lookX=lookY=0;attendAt=-10;};
canvas.onwheel=e=>{
 e.preventDefault();
 if(hunt.active||meal.active)return;
 if(watchFeet){pawZoom=clamp(pawZoom-e.deltaY*.00135,.74,1.44);return;}
 director='';idleDelay();
 if(viewKey==='fur'){furZoom=clamp(furZoom-e.deltaY*.00135,.64,1.85);return;}
 focusGoal=clamp(focusGoal-e.deltaY*.00135,0,1.6);select('free');
};
canvas.onkeydown=e=>{
 if(e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='KeyM'){
   e.preventDefault();if(!e.repeat)$('feed').click();return;
 }
 if(meal.active){
    const idx=['Digit1','Digit2','Digit3'].indexOf(e.code);
    if(idx!==-1&&!e.repeat)dishes[idx].click();
    if(e.code.startsWith('Arrow')){
       e.preventDefault();const d=meal.desired;
       meal.point(d.x+.126*((e.code==='ArrowRight')-(e.code==='ArrowLeft')),d.y+.093*((e.code==='ArrowUp')-(e.code==='ArrowDown')));
    }
    return;
 }
 if(e.code==='KeyT'){
   e.preventDefault();if(!e.repeat)wandButton.click();return;
 }
 if(hunt.active){
    if(e.code.startsWith('Arrow')){e.preventDefault();toyKeys.add(e.code);}
    if(e.code==='Space'||e.code==='Enter'){
       e.preventDefault();
       if(!e.repeat)hunt.aim(hunt.target.x>0?-.84:.84,.85);
    }
    return;
 }
 if(!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.repeat){
   if(e.code==='KeyK'){e.preventDefault();kneadButton.click();return;}
   if(e.code==='KeyP'&&knead.requested){e.preventDefault();pawsButton.click();return;}
 }
 if(e.code==='KeyF'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.repeat){
   e.preventDefault();change(viewKey==='fur'?'natural':'fur');return;
 }
 if(e.code==='KeyN'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.repeat){e.preventDefault();napButton.click();return;}
 if(e.code==='KeyB'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.repeat){e.preventDefault();meetEyes();return;}
 if(e.key===' '||e.key==='Enter')stopGuide();
 if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat){pat({p:vec(.12,3.15,2.82),n:vec(.24,-.79,.56).normalize()},true);hold=1.38;}}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){rotate(false);director='';idleDelay();select('free');yawGoal+=(e.key==='ArrowLeft'?-.11:.11);}
};
canvas.onblur=()=>{toyKeys.clear();if(!drag&&hand.live&&!teaching)finishPat(false);};
canvas.onkeyup=e=>{toyKeys.delete(e.code);if((e.key===' '||e.key==='Enter')&&hand.live&&!drag)finishPat(true);};
addEventListener('blur',()=>{
  resetToyInput();
  interruptAttention();stopGuide();fingers.clear();drag=null;hold=0;queuedMove=null;finishPat(false);
  lookX=lookY=0;
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){resetToyInput();interruptAttention();}
 last=performance.now();
});
let last=performance.now(),turn=0,nuzzle=0,nuzzleSide=0,lids=0,afterglow=0,cheekTurn=0;
const localCamera=vec(),inverseHead=new T.Matrix3(),inverseJoint=new T.Matrix3();
const headSkin=motion.palette[motion.index.head];
// Frame a sparse surface sample in camera space. In particular, follow
// the sweeping tail on narrow screens without losing the face or paws.
const stride=quality.mobile?79:53,nFrame=Math.ceil(base.count/stride);
const restCloud=new Float32Array(nFrame*3),cloud=new Float32Array(nFrame*3);
const cloudIds=new Uint8Array(nFrame*4),cloudWeights=new Float32Array(nFrame*4);
for(let i=0;i<nFrame;i++){
 const j=i*stride;
 restCloud.set(base.array.subarray(3*j,3*j+3),3*i);
 cloudIds.set(hitGeo.attributes.bones4.array.subarray(4*j,4*j+4),4*i);
 cloudWeights.set(hitGeo.attributes.mix4.array.subarray(4*j,4*j+4),4*i);
}
const stageCenter=vec(),center=vec(),detail=vec(),muzzle=vec(),headPivot=vec(0,3.4,2.02),across=vec(),up=vec(),direction=vec();
function cameraFrame(dt){
 const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
 direction.set(sy*ct,st,cy*ct);
 across.set(cy,0,-sy);up.crossVectors(direction,across);
 cloud.set(restCloud);skinPoints(cloud,cloudIds,cloudWeights,motion.palette);
 pelt.displace(cloud,stride);
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,floorMax=-Infinity;
 for(let i=0;i<cloud.length;i+=3){
   const x=cloud[i]*cy-cloud[i+2]*sy;
   const y=cloud[i]*up.x+cloud[i+1]*ct+cloud[i+2]*up.z;
   x0=Math.min(x0,x);x1=Math.max(x1,x);
   y0=Math.min(y0,y);y1=Math.max(y1,y);
   if(cloud[i+1]<.131)floorMax=Math.max(floorMax,y-cloud[i+1]*ct);
 }
 const aspect=innerWidth/innerHeight,short=innerHeight<530;
 const narrow=innerWidth<=810&&(!short||innerWidth<=516);
 const lowScreen=short&&innerWidth<=548;
 const kMargin=Math.max(biscuitView,pawView)*(short?(lowScreen?53:39):innerWidth<812?41:14);
 const bottom=clamp(((short?(narrow?95:61+28*motion.loaf):(narrow?158:111))+kMargin)/innerHeight,.108,.315+(lowScreen?.108:.087)*biscuitView);
 const top=clamp((short?35:52)/innerHeight,.052,.132);
 const height=Math.max((y1-y0+.33)/(1-bottom-top),(x1-x0+.52)/(.92*aspect),4.15);
 const close=Math.max(2.43+(short?.54:0),(1.97+.23*Math.abs(sy)+motion.belly*.25)/aspect);
 center.copy(across).multiplyScalar((x0+x1)*.5).addScaledVector(up,(y0+y1)*.5);
 detail.set(0,3.755-.18*motion.belly,2.265).applyMatrix4(headSkin);
 const faceMix=Math.min(1,focus),macro=T.MathUtils.smoothstep(focus,1,1.6);
 center.lerp(detail,faceMix);
 // Leave room for the far ear when the cat leans sideways on a phone.
 const framing=faceMix*clamp((.89-aspect)/.32,0,1);
 center.addScaledVector(across,framing*(.57*acting.x-.244*acting.roll+.16*acting.yaw));
 // Follow the animated nose bridge on a tight crop, even while the cat leans
 // forward. A wider vertical margin leaves the controls below the chin.
 if(macro>0){
   muzzle.set(0,3.619,aspect<1?2.423:2.675).sub(headPivot).applyMatrix3(sceneParams.pose.value)
     .add(headPivot).add(sceneParams.nudge.value).applyMatrix4(headSkin);
   center.lerp(muzzle,macro);
 }
 // Show the shoulder, back and face together during the optional tutorial.
 const portrait=lerp(height,close,faceMix);
 const zoom=lerp(portrait,Math.max(short?1.76:1.38,(1.39+.19*Math.abs(sy))/aspect),macro);
 let h=lerp(zoom,Math.max(3.96,5.71/aspect),lessonView);
 const blend=touchEase(fullBody.weight);
 let offset=lerp(lerp((bottom-top)*.5,.034,faceMix*(1.-blend)),.04,lessonView);
 center.lerp(detail.set(.24,3.02,.62),lessonView);
 // Lock onto the rib cage, independently of the head and the fur dent.
 // This keeps the same patch under the hand during a head turn.
 if(furView>0){
    const width=clamp((aspect-.68)/.94,0,1);
    const offsetZ=lerp(.39+.56*width*(1.-motion.curl),.068,lessonView);
    const rib=detail.set(.48,2.858+.102*width,offsetZ).applyMatrix4(motion.palette[motion.index.ribs]);
    center.lerp(rib,furView);
    h=lerp(h,Math.max(short?2.48:2.12+.29*width*(1.-lessonView),(1.94+1.09*lessonView)/aspect)/lerp(furZoom,1,lessonView),furView);
 }
 // Hold both pads and the eyes in one stable crop. A second, lower
 // camera lets the player inspect a full weight transfer at paw level.
 if(biscuitView>.0001||pawView>.0001){
    const phone=clamp((1.03-aspect)/.62,0,1);
    const anchorX=.01+phone*.02;
    const full=detail.set(anchorX,1.395,2.19+.222*phone);
    full.addScaledVector(across,.782*T.MathUtils.smoothstep(aspect,.76,1.34));
    const span=Math.max(3.46/(1-bottom-top),(3.71-1.47*phone)/aspect);
    center.lerp(full,biscuitView);
    h=lerp(h,span,biscuitView);
    const low=detail.set(.0,.268+(.605+.229*(1-T.MathUtils.smoothstep(innerHeight,570,754)))*phone,2.719);
    center.lerp(low,pawView);
    h=lerp(h,Math.max(1.45/(1-bottom-top),1.963/aspect)/pawZoom,pawView);
 }
 // Frame the whole path once. Restore extracted root travel along the
 // viewing plane, so a planted foot stays on the same point on the rug.
 let lockedLine=0;
 if(blend>0){
    const walking=fullBody.kind==='stroll',stretching=fullBody.kind==='bow';
    const narrowness=clamp((1.16-aspect)/.62,0,1);
    const cx=walking?-.8+.17*narrowness:stretching?.82-.35*narrowness:.054;
    const cy=walking?2.41:stretching?2.81:2.52;
    const width=walking?11.73-2.62*narrowness:stretching?8.86-1.58*narrowness:7.12;
    const tall=stretching?6.48+.34*narrowness:6.12+.28*narrowness;
    const span=Math.max(tall/(1-bottom-top),width/aspect);
    stageCenter.copy(across).multiplyScalar(cx).addScaledVector(up,cy);
    stageCenter.z-=fullBody.travel;
    center.lerp(stageCenter,blend);
    h=lerp(h,span,blend);
    lockedLine=clamp(.5-offset+(cy-.39)/span-.074,.205,.61);
 }
 // A fixed play area keeps the reachable arc stationary on the screen.
 // Only move in for the roll, after the catch has been decided.
 if(hunt.stage>.0001){
   const phone=clamp((1.21-aspect)/.77,0,1);
   const gather=hunt.roll;
   const baseHeight=Math.max(short?7.36:5.95+.63*phone,(9.13-3.68*phone)/aspect);
   const hugHeight=Math.max(short?6.47:4.84,(7.73-2.19*phone)/aspect);
   const ready=1-(hunt.phase==='enter'?(1-motion.down*(1-motion.belly)*(1-motion.loaf)):0);
   const weight=hunt.stage*(.43+.57*ready);
   const cx=lerp(-.934+.356*phone,-.341+.44*phone,gather);
   const cy=lerp(.817-.443*phone,.753-.362*phone,gather);
   toyFocus.copy(across).multiplyScalar(cx).addScaledVector(up,cy);
   center.lerp(toyFocus,weight);
   h=lerp(h,lerp(baseHeight,hugHeight,gather),weight);
   offset=lerp(offset,short?.041:.026,weight);
 }
 if(meal.stage>.0001){
    const phone=clamp((1.17-aspect)/.72,0,1),treat=meal.kind==='treat';
    const ready=meal.stage*(.52+.48*motion.down*(1-motion.curl));
    detail.set(.0,treat?1.36:1.09,2.776+.103*phone);
    center.lerp(detail,ready);
    h=lerp(h,Math.max(short?4.22:3.39,(4.641-1.91*phone)/aspect),ready);
    offset=lerp(offset,short?.055:.048,ready);
 }
 roomParams.aspect.value=aspect;
 roomParams.paws.value=pawView;
 // Follow only when the floor would be above the blanket. Dampen motion
 // from individual step contacts to keep the window steady while petting.
 const limit=.5-offset+(center.dot(up)-floorMax)/h-.086;
 const line=lerp(Math.min(clamp(limit,.205,.61),.61-.192*motion.curl-.078*motion.loaf),.61-.155*motion.curl,faceMix);
 roomParams.horizon.value=lerp(roomParams.horizon.value,lerp(line,lockedLine,blend),1-Math.exp(-6.8*dt));
 eye.top=h*(.5-offset);eye.bottom=h*(-.5-offset);eye.right=h*aspect*.5;eye.left=-eye.right;
 eye.position.copy(center).addScaledVector(direction,20);
 eye.lookAt(center);eye.updateProjectionMatrix();
 inverseHead.copy(sceneParams.pose.value).transpose();
 inverseJoint.setFromMatrix4(headSkin).transpose();
 localCamera.copy(direction).applyMatrix3(inverseJoint).applyMatrix3(inverseHead);
 sceneParams.reflection.value.set(localCamera.x,localCamera.y);
}
const rotation=new T.Matrix4(),angles=new T.Euler(),gaze=new T.Vector2();
// Project the eyes once per hover frame. Avoid full mesh raycasts until a press.
const leftEye=vec(),rightEye=vec(),spot=vec();
function projectFace(out,x,y,z){
 out.set(x,y,z).sub(headPivot).applyMatrix3(sceneParams.pose.value)
    .add(headPivot).add(sceneParams.nudge.value).applyMatrix4(headSkin).project(eye);
 out.x=(1+out.x)*.5*innerWidth;out.y=(1-out.y)*.5*innerHeight;
 return out;
}
const language={
 blink:'橘子慢慢眨了眨眼',chin:'下巴抬起来了，轻轻挠一挠',
 cheek:'它把脸凑过来了，摸摸这边',again:'橘子又往你手心蹭了一下',
 pause:'橘子躲了一下，让它歇会儿',back:'它又回头看你了'
};
const acting={yaw:0,tilt:0,roll:0,x:0,y:0,z:0,blink:0,ear:0,tail:0,sniff:0,lock:0,
    lookX:0,lookY:0,purr:0,avoid:0,soft:0};
const channels=Object.keys(acting);
let faceAim=null,offered=false;
function attentionFrame(dt,blocked){
 const stable=motion.settled&&!motion.belly&&!motion.bow&&!life.inviting;
 const facing=localCamera.z>.57;
 const ready=stable&&facing;
 faceAim=cursor&&ready&&!blocked&&!drag?faceTarget(cursor,
    projectFace(leftEye,-.27,3.70,2.749),projectFace(rightEye,.27,3.71,2.749)):null;
 const act=attention.step(dt,{automatic:life.automatic,ready,blocked,rolling:life.rolling,
    aim:faceAim,still:nowT-quietSince>.112,hand,zone});
 for(const key of channels){
    const rate=key==='sniff'?27:key==='blink'||key==='avoid'?19:11;
    acting[key]=lerp(acting[key],act[key],1-Math.exp(-dt*rate));
 }
 if(meet.getAttribute('aria-pressed')!==String(attention.requested))
    meet.setAttribute('aria-pressed',attention.requested);
 if(!knead.requested&&viewKey!=='fur'&&!nap.active&&!teaching&&!bellyHint&&(act.phase||offered||hand.live)){
    const hint=act.phase==='offer'?'轻按白圈，等它蹭过来':howTo;
    if($('help').textContent!==hint)$('help').textContent=hint;
 }
 if(act.notice){
    if(act.notice==='pause'){affection.cancel();hold=0;}
    if(act.notice==='blink')blinkAt=nowT+3.48;
    toast(language[act.notice],act.notice==='cheek'||act.notice==='chin'?2.62:1.68);
 }
 return act;
}
// Keep the touch cue on the moving cheek, including during a camera transition.
function showOffer(act){
 const visible=act.marker>.002&&!hand.live;
 if(visible){
   eye.updateMatrixWorld();
   const chin=act.place===0;
   projectFace(spot,act.place*.421,chin?3.108:3.448,chin?2.81:2.646);
   const drift=.89+.09*Math.sin(5.22*nowT);
   invite.style.transform='translate3d('+spot.x+'px,'+spot.y+'px,0) scale('+drift+')';
   invite.style.opacity=String(.81*act.marker);
 }else if(offered)invite.style.opacity=0;
 offered=visible;
}
// Only sample actual animation callbacks. Fixed-time replays and tests keep
// their own clocks, and a background tab cannot lower the quality level.
function paint(now){
 if(document.hidden){last=now;requestAnimationFrame(paint);return;}
 if(quality.sample(now-last))resize();
 frame(now);
}
function frame(now){
 const dt=clamp((now-last)/1000,.00001,.096);last=now;nowT+=dt;
 const t=nowT,ease=r=>1-Math.exp(-r*dt);
 teach(dt);movePat();
 room.step(dt,document.body.classList.contains('window'));
 const hearing=!(meal.active||hunt.active||nap.active||teaching||hand.live||drag||attention.busy)&&motion.settled?room.follow:0;
 const blocked=hearing>.01||!$('windowPanel').classList.contains('off')||hunt.active||meal.active||teaching||spin||!$('views').classList.contains('off')||document.hidden||
    drag?.kind==='orbit'||drag?.kind==='pinch';
 hand.step(dt,t);
 const wasResting=nap.active;
 nap.step(dt,hand.live);
 if(wasResting&&!nap.active){life.interrupt(19);automaticAction=false;blinkAt=t+2.48;}
 showNap();
 const hello=familiar.greeting(t,life.automatic&&!blocked&&!hand.live&&!drag&&!nap.active&&
   !attention.busy&&motion.settled&&motion.goal==='stand'&&viewKey==='face'&&attendAt<0);
 if(hello){
    life.interrupt(17);
    nearCat.welcome(t,hello==='play');
    if(['chin','left','right'].includes(hello))attention.request();
    if(hello==='back')perform('down',true);
    if(hello==='play'){
       temper.spark=.86;toast('橘子在找上次的羽毛',2);
    }
    if(hello==='head')toast('它又把小脑袋凑过来了',1.9);
 }
 const act=attentionFrame(dt,blocked||nap.active||knead.requested);
 const occupied=nap.active||blocked||nearCat.active||!!drag||hold>0||attention.busy||attention.tracking;
 coatLayer.step(hand,dt);
 sceneParams.coatActive.value=coatLayer.count>0;
 const feeling=temper.step(dt,{motion,hand,nap,hunt,act,zone,blocked:occupied,automatic:life.automatic,lesson:teaching,feeding:meal.active});
 const nextCue=feeling||life.step(dt,motion,zone,occupied||temper.pending,hand.quality);
 if(nextCue==='ask')meetEyes();
 else if(nextCue)perform(nextCue,true);
 if(director!=='bow'&&director!=='stroll'&&director!=='walk')prepare=0;
 const pause=Math.min(prepare,dt);prepare-=pause;
 const settled=motion.settled&&!motion.belly&&!motion.loaf&&!motion.bow;
 const affectionBusy=nap.active||blocked||knead.requested||attention.wary||life.rolling;
 const closeUp=nearCat.step(dt,t,{hand,zone,aim:faceAim,still:nowT-quietSince>.1,auto:life.automatic,
   ready:settled&&!attention.busy,busy:affectionBusy,guard:temper.guard,warmth:temper.comfort,
   playful:familiar.playful,calm:familiar.calm});
 if(closeUp.remember)familiar.learn(closeUp.remember,t);
 if(closeUp.notice==='smell')toast('先闻一闻你的手',1.17);
 if(closeUp.notice==='kiss')toast('橘子轻轻舔了你一下',1.42);
 airClock+=dt*lerp(2.28+.67*temper.spark,1.89,nap.weight);
 const quietBreath=.5-.5*Math.cos(airClock+.14*Math.sin(t*1.15));
 const lung=sound.breath?.()??quietBreath;
 const ribs=sceneParams.respiration;
 ribs.value=lerp(ribs.value,lung,ease(10));
 motion.step(dt-pause,t,zone==='肚皮'?touch:0,nap,ribs.value);
 const action=motion.action,p=motion.progress;
 const gentle=hand.live&&hand.quality>.62&&zone!=='尾巴'&&zone!=='爪子'&&zone!=='鼻尖';
 knead.step(dt,gentle);
 toyInput(dt);hunt.step(dt);
 if(hunt.active)playUI();
 meal.step(dt);meal.apply();
 if(meal.active){syncMeal();if(meal.finished)putAway(true);}
 roughTime=hand.live&&knead.requested&&hand.rough>.65?roughTime+dt:0;
 if(roughTime>.52){endKnead();toast('橘子收好爪子，想歇一会儿',1.65);}
 syncKnead();
 touchRig.step(dt,t,closeUp,temper.comfort,sceneParams.day.value>.1,nap.active||meal.active||hunt.active||teaching);
 sceneParams.scrub.value.lerp(strokeForce.set(hand.flow.x,hand.flow.y,zone==='脸颊'&&hand.live?hand.pressure:0),ease(12));
 const faceAct=expression(action,p,motion.strength);
 const {wash,yawn,rub}=faceAct;
 const gesture=Math.max(wash,yawn,rub);
 if(director==='stroll'&&motion.settled&&motion.goal==='stand'){
   director='park';
   fullBody.parked=true;
   $('help').textContent='它回头了，试试和它对视';
 }
 if(director!=='park')fullBody.parked=false;
 if(director&&director!=='park'&&motion.settled&&motion.goal!==director){
   if(director==='rub'||director==='yawn'){
      select('face');focusGoal=1;
   }
   if(director==='wash'||director==='walk'&&!life.inviting)focusGoal=0;
   if(director!=='walk'||!life.inviting)director='';
 }
 // Use a steady camera while the paws are carrying weight. Keep the last
 // landing point as the regular camera takes over, including interruptions.
 const moving=action==='walk'||action==='stroll';
 const staged=fullBody.parked||director&&(moving&&director===action||
    director==='bow'&&!action&&!motion.sit&&!motion.belly&&!motion.down&&
    (prepare<=0||fullBody.kind!=='stroll'||!fullBody.weight));
 if(staged&&!fullBody.parked){
   fullBody.kind=director;
   fullBody.travel=moving?motion.travel:0;
 }
 fullBody.weight=clamp(fullBody.weight+dt*(staged?2.4:-1.7),0,1);
 approach=lerp(approach,rub*Math.sin(p*Math.PI)**2,ease(13));
 if(shownGoal!==motion.goal){
    shownGoal=motion.goal;
    for(const button of actionButtons)button.setAttribute('aria-pressed',button.dataset.action===shownGoal);
 }
 const {sit,down,bow,belly,loaf,curl}=motion;
 pelt.follow(motion);
 if(action==='kick')pelt.weights.y*=1-T.MathUtils.smoothstep(p,.0,.167)*(1-T.MathUtils.smoothstep(p,.827,.997));
 sceneParams.tailFreedom.value=1-.82*(sit+down)-.35*bow-.15*curl;
 if((belly>.91)!==bellyHint){
    bellyHint=belly>.91;
    if(!teaching&&!nap.active)$('help').textContent=bellyHint?'轻轻揉揉肚皮，看看它的小爪子':howTo;
 }
 ground();
 const reply=affection.sample(t);
 // Follow a new touch continuously, even when it interrupts a nuzzle mid-tilt.
 nuzzle=lerp(nuzzle,reply.approach,ease(10.8));
 nuzzleSide=lerp(nuzzleSide,reply.approach*reply.side,ease(10.8));
 lids=lerp(lids,reply.blink,ease(14.6));
 afterglow=lerp(afterglow,reply.purr,ease(6.8));
 cheekTurn=lerp(cheekTurn,rubX*touch,ease(11));
 if(reply.announce&&!teaching&&!attention.busy&&!act.notice){
   toast('橘子又把脸凑了过来',1.48);
   if(!belly)$('help').textContent=howTo;
 }
 if(!nap.active&&!teaching&&hand.notice&&!attention.wary&&!act.notice){
   lastZoneMessage=t;
   toast(({along:'顺着毛摸，橘子眯起了眼',against:'毛被揉蓬了，耳朵抖了一下',
           firm:'轻一点，橘子更喜欢轻轻摸',fast:'慢一点，橘子在看你的手'})[hand.notice],1.55);
 }
 sceneParams.clockT.value=t;
 if(reveal>0&&((reveal-=dt)<=0))$('status').style.opacity=0;
 if(!hand.live)hold=Math.max(0,hold-dt);
 touch=lerp(touch,hold>0?1:0,ease(hold>0?12:4.5));
 // A soft stroke and an abrupt pass have different posture and sound.
 if(hand.surprise>.35)flickSide=hand.side;
 flinch=lerp(flinch,hand.surprise,ease(23));
 easeIn=lerp(easeIn,hand.along,ease(9));
 alert=lerp(alert,Math.max(1-clamp(hand.quality,0,1),hand.against),ease(12));
 const welcome=(1-.86*alert)*(1-acting.avoid);
 sweet=lerp(sweet,hold>0?welcome:0,ease(hold>0?6:1.6));
 under=lerp(under,zone==='下巴'?touch*welcome:0,ease(8));
 scalp=lerp(scalp,zone==='头顶'?touch:0,ease(8));
 sceneParams.touched.value=touch;
 sceneParams.swish.value=(zone==='尾巴'?touch:0)+.71*nuzzle+.49*approach+flickSide*1.12*flinch+.21*easeIn*Math.sin(4*t)+acting.tail;
 sceneParams.nudge.value.set(.127*nuzzleSide-.048*flickSide*flinch,
    .011*nuzzle+.034*easeIn+.041*flinch,.169*nuzzle+.061*easeIn-.073*flinch);
 sceneParams.nudge.value.x+=acting.x+closeUp.dx+.062*closeUp.sway+.045*closeUp.side*closeUp.bump;
 sceneParams.nudge.value.y+=acting.y-closeUp.dy+.048*closeUp.chin+.029*closeUp.bump-.047*closeUp.lick;
 sceneParams.nudge.value.z+=acting.z+.143*closeUp.boop+.079*closeUp.bump+.113*closeUp.close;
 sceneParams.nudge.value.multiplyScalar(1-.94*nap.weight);
 const warm=temper.comfort*(1-temper.guard)*(hunt.active?0:1);
 const soothed=Math.max(.42*warm,knead.purr,sweet*(1-.4*nap.weight),afterglow,.925*approach,acting.purr,
   nap.weight*(.19+.26*nap.peek))*(1-acting.avoid);
 sceneParams.contentment.value=soothed;
 pulsePad(t,gentle&&!teaching&&drag?.kind==='pet',soothed,ribs.value,knead.beats);
 const vowel=sound.enabled?sound.tick({
   outside:document.body.classList.contains('window')?outside:'',curtain:room.closed,doze:temper.doze,
   motion,meal,hunt,nap,knead,act,hand,closeUp,face:faceAct,noseAt,gentle,zone,focus,
   automatic:automaticAction,guide:teaching,again:reply.announce,
   pan:(.21*acting.x+.22*nuzzleSide-.16*Math.sin(yaw)*(1-clamp(focus,0,1))),
   comfort:soothed*(.79+.27*easeIn)*welcome
 }):0;
 sceneParams.relax.value=Math.max(soothed,acting.soft,.57*temper.doze);
 const unsettled=(1-nap.weight)*(1-gesture);
 sceneParams.nudge.value.y+=.014*temper.spark*unsettled*Math.sin(temper.breath);
 sceneParams.swish.value+=unsettled*((.68*temper.spark+.38*temper.miss)*Math.sin(temper.flick)
    +.76*temper.guard*Math.sin(temper.flick*1.43)+closeUp.look*.86*Math.sin(6.1*t));
 const nearNose=t-noseAt,flick=t-earAt;
 sceneParams.sniff.value=Math.max(acting.sniff,closeUp.sniff,
   (1-acting.avoid)*(bell((nearNose-.14)/.083)+.83*bell((nearNose-.39)/.104)));
 sceneParams.tingle.value=bell((flick-.138)/.092)+.31*bell((flick-.41)/.083)+1.23*flinch;
 sceneParams.day.value=lerp(sceneParams.day.value,document.body.classList.contains('window')?1:0,ease(3.4));
 const attentive=1-T.MathUtils.smoothstep(t-attendAt,1.28,3.2);
 if(t>glanceAt){
   glanceX=(rand()-.5)*.5;glanceY=(rand()-.52)*.34;
   glanceAt=t+1.6+rand()*3.75;
 }
 const blinkDelta=t-blinkAt;
 // The eyes shut quickly, then open a little more slowly.
 const closeTime=slowBlink?.199:.077,openTime=slowBlink?.348:.132;
 const natural=bell(Math.max(0,Math.abs(blinkDelta)-(slowBlink?.104:.022))/(blinkDelta<0?closeTime:openTime));
 if(blinkDelta>.84){blinkAt=t+2.32+rand()*3.46;slowBlink=rand()<.29;lidLead=rand()<.5?-1:1;}
 const cheek=zone==='脸颊',stroke=t-strokeAt;
 const response=zone==='肚皮'?1.06:zone==='下巴'||zone==='头顶'?1.19:cheek?1.04:zone==='耳朵'?.83:zone==='后背'||zone==='胸口'?.68:zone==='鼻尖'?.29:.16;
 const favourite=familiar.favorite();
 const familiarSpot=favourite===({下巴:'chin',脸颊:rubX>0?'left':'right',头顶:'head',后背:'back'})[zone];
 const pleasure=(response+(familiarSpot?.138:0)+.094*Math.sin(stroke*3.1)+.53*easeIn)*welcome;
 rest=lerp(rest,touch*pleasure,ease(hold>0?8:3.1));
 sceneParams.blink.value=clamp(Math.max(natural,temper.doze*(.32+.35*bell(Math.sin(t*.736)*3.)),knead.eyes,acting.blink,lids,rest,faceAct.blink,bow**4*.824,zone==='鼻尖'?.72*bell((nearNose-.34)/.113):0),0,1);
 sceneParams.blink.value=lerp(sceneParams.blink.value,nap.eyes,nap.weight);
 sceneParams.blink.value=clamp(Math.max(sceneParams.blink.value*(1-.48*closeUp.peek),.58*closeUp.peek,.73*closeUp.bump,.49*closeUp.boop,.984*closeUp.close),0,1);
 const aim=(1-.7*sceneParams.blink.value)*(1-.89*wash);
 // Relative to the animated eyes, look at a fingertip before turning the
 // muzzle. Avoid jitter as the pointer comes to rest or a slow blink starts.
 const trackX=faceAim?clamp(.55*faceAim.x,-1,1):lookX;
 const trackY=faceAim?clamp(.66*faceAim.y,-1,1):lookY;
 // A quick refixation followed by a longer hold, damped while
 // watching the player. Never introduce an oscillation into the pupil.
 if(t>littleLook){
    littleLook=t+.54+rand()*1.62;
    fixX=(rand()-.5)*.23;fixY=(rand()-.5)*.14;
 }
 const drift=1-.91*attentive;
 const gx=trackX*attentive+glanceX*.62*drift+fixX*drift+.25*nuzzleSide+.66*flickSide*alert;
 const gy=trackY*attentive+glanceY*.67*drift+fixY*drift-.29*nuzzle;
 sceneParams.look.value.lerp(gaze.set(
    lerp(gx,acting.lookX,acting.lock)*aim,lerp(gy,acting.lookY,acting.lock)*aim+.49*wash+.44*knead.effort),ease(13.4));
 if(hearing>0)sceneParams.look.value.lerp(gaze.set(-.92+.22*room.swing,-.41),hearing);
 const nearHand=faceAim?attentive*(1-acting.lock):0;
 const lift=trackX*nearHand*.087-.26*hearing-.27*closeUp.listen;
 if(closeUp.curious>.001)sceneParams.look.value.lerp(gaze.set(-.72*closeUp.look,.48*closeUp.look),closeUp.curious);
 const ear=acting.ear+unsettled*(.32*temper.guard+.12*temper.doze-.082*temper.spark);
 const earTurn=sceneParams.earTurn.value;
 earTurn.x=lerp(earTurn.x,ear*(act.side<0?1:.74)+lift+Math.max(0,-nap.twitch),ease(13));
 earTurn.y=lerp(earTurn.y,ear*(act.side>0?1:.74)-lift+Math.max(0,nap.twitch),ease(13));
 sceneParams.pupil.value=pupilWidth(dt,t,sceneParams.day.value*room.brightness,
   Math.max(flinch,.71*acting.avoid,.61*temper.spark),Math.max(attentive,acting.lock*.79),soothed);
 // Continue a short cheek rub after the hand stops. Keep both paws planted.
 lean=lerp(lean,cheek?touch*welcome*Math.sign(rubX)*(.67+.33*Math.sin(4.5*stroke-.9)):0,ease(7.2));
 bob=lerp(bob,(cheek||zone==='下巴')?touch*(.6+.4*Math.sin(stroke*4.-1.3)):0,ease(5.8));
 if(viewKey==='natural'){
    const phone=clamp((1-eye.aspect)*2,0,1);
    yawGoal=near(yaw,.96-.42*sit+.24*bow+.018*down+.012*belly-phone*(.32-.18*sit+.21*belly+.09*down));
    tiltGoal=.108+.021*sit+.078*down+.074*belly+.026*bow+phone*(.09+.092*down+.21*belly);
    yawGoal=near(yaw,lerp(lerp(yawGoal,near(yaw,.69-.28*phone),loaf),near(yaw,1.795),curl));
    tiltGoal=lerp(tiltGoal+.061*loaf,.575,curl);
 }else if(viewKey==='fur'){
    yawGoal=near(yaw,1.354-.46*curl+.82*belly);
    tiltGoal=.383+.09*sit+.68*curl+.43*belly;
 }else if(viewKey==='face'||viewKey==='macro'){
    const macro=viewKey==='macro';
    yawGoal=near(yaw,lerp(macro?.135:.13+.23*belly+.055*sit,2.05,curl));
    tiltGoal=lerp(macro?.032:.018+.084*belly,.31,curl);
 }
 if(director){
   const inSeat=T.MathUtils.smoothstep(sit,.12,.94);
   if(director==='walk'){
      yawGoal=near(yaw,.674);tiltGoal=.135;focusGoal=0;
   }else if(director==='stroll'||director==='park'||director==='bow'){
      const phone=clamp((1.16-eye.aspect)/.62,0,1);
      const ambling=director!=='bow';
      yawGoal=near(yaw,ambling?1.175-.416*phone:1.14-.362*phone);
      tiltGoal=ambling?.151:.118+.074*phone;focusGoal=0;
   }else if(director==='knead'){
      const phone=clamp((1.02-eye.aspect)/.57,0,1);
      yawGoal=near(yaw,watchFeet?.18:.508-.322*phone);
      tiltGoal=watchFeet?.392:.148+.037*phone;focusGoal=0;
   }else if(director==='wash'){
      yawGoal=near(yaw,.528+.095*faceAct.wipe);
      focusGoal=.522*inSeat;tiltGoal=.107;
   }else if(director==='yawn'){
      yawGoal=near(yaw,.418);
      focusGoal=.814*inSeat;tiltGoal=.079;
   }else if(director==='rub'){
      yawGoal=near(yaw,.18);tiltGoal=.045;
      focusGoal=action==='rub'?.62+.338*T.MathUtils.smoothstep(p,0,.7):.26;
   }
 }
 if(hunt.active){
    toyCamera(dt);
    sceneParams.look.value.set(hunt.gazeX,hunt.gazeY);
    sceneParams.pupil.value=lerp(sceneParams.pupil.value,hunt.hit?9.1:11.9,hunt.stage);
    sceneParams.blink.value=lerp(sceneParams.blink.value,Math.max(hunt.eyes,natural*(1.-hunt.jump)*.47),hunt.stage);
    sceneParams.tailFreedom.value*=.53;
    sceneParams.swish.value+=.94*Math.sin(8.4*t)*hunt.stage;
    sceneParams.earTurn.value.multiplyScalar(.42);
 }
 if(meal.active){
    const phone=clamp((1.12-eye.aspect)/.65,0,1);
    yawGoal=near(yaw,(meal.kind==='treat'?.725:1.09)-.532*phone);
    tiltGoal=(meal.kind==='treat'?.123:.198)+.116*phone;focusGoal=0;
    sceneParams.look.value.set(meal.kind==='treat'?meal.goal.x*.89:0,.46);
    sceneParams.blink.value=Math.max(meal.blink,natural);
    sceneParams.sniff.value=meal.scent;
    sceneParams.nudge.value.set(0,0,0);
    sceneParams.relax.value=0;
 }
 const framingKnead=director==='knead'&&knead.requested;
 if(watchFeet&&!framingKnead)chooseFeet(false);
 const restReady=T.MathUtils.smoothstep(down,.23,.95)*(1-loaf)*(1-belly);
 biscuitView=lerp(biscuitView,framingKnead?restReady:0,ease(5.7));
 pawView=lerp(pawView,watchFeet?1:0,ease(6.04));
 if(keepClose&&!hand.live&&hold<=0)keepClose=false;
 const practicing=(teaching||keepClose)&&motion.settled;
 lessonView=lerp(lessonView,practicing?1:0,ease(4.6));
 if(practicing){yawGoal=near(yaw,1.316);tiltGoal=.317;}
 if(spin)yawGoal+=.31*dt;
 furView=lerp(furView,viewKey==='fur'?1:0,ease(6.9));
 if(furView<.0001)furView=0;
 focus=lerp(focus,focusGoal,ease(director?3.74:7));
 yaw=lerp(yaw,yawGoal,ease(10));tilt=lerp(tilt,tiltGoal,ease(10));
 const active=(viewKey==='natural'||viewKey==='face'||viewKey==='macro'||viewKey==='free'&&!spin);
 // Continue the last baked glance into the live gaze instead of turning
 // forward for one frame between the clip and the standing pose.
 const towards=.954-.275*clamp((1.16-eye.aspect)/.62,0,1);
 const glance=action==='stroll'?T.MathUtils.smoothstep(p,.801,.983):0;
 const turnTarget=practicing?.701:viewKey==='fur'?.37:director==='walk'?.32:
    director==='stroll'?lerp(.127,towards,glance):director==='park'?towards:
    director==='bow'?.231:director?.036:viewKey==='natural'?.56-.324*sit-.242*bow-.11*down-.408*belly:0;
 turn=lerp(turn,turnTarget*(1-.39*loaf)*(1-curl),ease(7));
 angles.set(-.103*down-.048*bow-.12*nuzzle-.265*under+.092*scalp-.063*bob+.015*Math.sin(t*1.6)+(active?.055*sceneParams.look.value.y:0)-.039*sceneParams.sniff.value,
   turn+.144*alert*flickSide+.152*nuzzleSide+.014*Math.sin(t*.89)+.21*cheekTurn+.092*lean+(active?.096*sceneParams.look.value.x:0),
   (active?-.055+.025*Math.sin(t*.95)-.061*sceneParams.look.value.x:0)-.156*nuzzleSide-.138*lean+.041*scalp-.041*under+.072*flinch*flickSide,'YXZ');
 angles.x+=.084*temper.doze-.051*warm-.108*closeUp.chin*(1-.88*closeUp.lick)
       -.069*closeUp.bump+.108*closeUp.lick+.036*closeUp.curious+(favourite==='head'?.157*closeUp.curious:0);
 angles.y+=.114*closeUp.sway+.66*closeUp.dx+.16*closeUp.lick*closeUp.lickX-.124*closeUp.look;
 angles.z+=.132*closeUp.curious-.109*closeUp.sway+.066*closeUp.side*closeUp.peek;
 angles.x-=.16*hearing;angles.y-=.54*hearing;angles.z+=.123*hearing;
 angles.z+=.043*warm*Math.sin(t*1.62);
 angles.y+=.12*temper.guard*unsettled*act.side;
 angles.x+=.077*knead.effort-.122*knead.trust;
 angles.y+=.107*knead.effort*(1-T.MathUtils.smoothstep(p,.71,.889));
 angles.z-=.052*knead.trust;
 angles.x+=acting.tilt+.053*trackY*nearHand;
 angles.y+=acting.yaw+.081*trackX*nearHand;
 angles.z+=acting.roll-.059*trackX*nearHand;
 // Keep the paw and muzzle aligned while washing, then turn into the hand.
 angles.x*=1-.95*gesture;
 angles.y=angles.y*(1-.97*gesture)+approach*lookX*.14*attentive;
 angles.z*=1-.94*gesture;
 // Limit floor-side head motion once her cheek rests on the ground.
 angles.x=angles.x*(1-.92*curl)-.052*nap.peek;
 angles.y*=1-.66*belly-.92*curl;
 angles.z*=1-.58*belly-.92*curl;
 sceneParams.nudge.value.x*=1-.78*belly;
 if(hunt.active){
   const weight=hunt.stage*(1.-curl)*(1.-belly);
   angles.x=lerp(angles.x,hunt.pitch-.035+.013*hunt.roll,weight);
   angles.y=lerp(angles.y,hunt.turn+.014*Math.sin(3.7*t),weight);
   angles.z=lerp(angles.z,-.097*hunt.turn-.13*hunt.roll,weight);
 }
 if(meal.active){
   const settle=meal.stage*(1-curl)*(1-belly);
   angles.x*=1-settle;angles.y*=1-settle;angles.z*=1-settle;
 }
 const b=sceneParams.blink.value;
 const trailing=clamp((b-lastLid)/dt,-6,6);lastLid=b;
 const stagger=(1-nap.weight)*(clamp(lidLead*.016*trailing+.12*lean,-.104,.104)+.355*closeUp.side*closeUp.peek);
 sceneParams.lidOffset.value=clamp(stagger,-Math.min(b,1-b),Math.min(b,1-b));
 const softness=(.78+.22*soothed)*(1-.74*Math.max(temper.spark,alert,hearing,acting.avoid));
 sceneParams.velvet.value=lerp(sceneParams.velvet.value,softness,ease(5.2));
 sceneParams.pose.value.setFromMatrix4(rotation.makeRotationFromEuler(angles));
 updateMouth(Math.max(faceAct.open,meal.open,vowel),Math.max(faceAct.lick,meal.lick,closeUp.lick),meal.kind==='water'&&meal.active,closeUp.lickX*closeUp.lick,closeUp.lick);
 if(table)table(meal);
 cameraFrame(dt);
 if(closeUp.close>.0001&&(viewKey==='face'||director==='rub')&&focus>.7){
    const z=1/(1+.41*closeUp.close*touchEase((focus-.7)/.25));
    eye.left*=z;eye.right*=z;eye.top*=z;eye.bottom*=z;eye.updateProjectionMatrix();
 }
 showOffer(act);
 if(drawToy)drawToy(hunt,eye,across,direction,dt);
 drawBell(room,eye,!meal.active&&!hunt.active&&document.body.classList.contains('window'));
 renderer.render(scene,eye);
 requestAnimationFrame(paint);
}
$('loading').classList.add('off');frame(performance.now());
}
function showRetry(message){
 const loading=$('loading');loading.classList.remove('off');
 const inner=document.createElement('div'),retry=document.createElement('button');
 inner.textContent=message;retry.textContent='重新打开';retry.onclick=()=>location.reload();
 inner.append(retry);loading.replaceChildren(inner);
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();showRetry('画面暂时中断了，请重新打开。');});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
start().catch(err=>{console.error(err);showRetry('暂时没能载入橘子，请检查网络和 WebGL 2 支持。 '+err.message);});
