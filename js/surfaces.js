import * as T from './vendor/three.module.min.js'
import { cover } from './constants.js'

export function paint(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function haloMap() {
  return paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [x, a] of [
      [0, 1],
      [0.08, 0.64],
      [0.23, 0.32],
      [0.48, 0.11],
      [1, 0],
    ])
      g.addColorStop(x, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

// Tileable, multi-scale surface variation. Separate channels for pitting,
// scratches, and broad roughness variation.
function noiseMap() {
  const size = 512,
    data = new Uint8Array(size * size * 4)
  const fields = [4, 8, 16, 32, 64, 128, 256].map((n) => {
    const field = Float32Array.from({ length: n * n }, () => Math.random() - 0.5)
    const at = (x, y) => field[(y % n) * n + (x % n)]
    return (x, y) => {
      x *= n / size
      y *= n / size
      const i = x | 0,
        j = y | 0,
        u = x - i,
        v = y - j
      return (
        (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
        (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
      )
    }
  })
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      let a = 0
      for (let j = 0; j < fields.length; j++) a += fields[j](x, y) * 0.72 ** j
      data[i] = Math.min(255, Math.max(0, 128 + 120 * a))
      data[i + 1] = Math.random() * 255
      data[i + 2] = 135 + fields[4](x, y) * 100 + fields[6](x, y) * 90
      data[i + 3] = 255
    }
  for (let i = 0; i < 1800; i++) {
    let x = Math.random() * size,
      y = Math.random() * size
    const angle = Math.random() * 6.28,
      l = Math.random() ** 4 * 43
    for (let j = 0; j < l; j++) {
      data[4 * ((y & 511) * 512 + (x & 511)) + 2] = Math.random() * 75
      x += Math.cos(angle)
      y += Math.sin(angle)
    }
  }
  const map = new T.DataTexture(data, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function shadeMap() {
  const map = paint(896, 1280, (c, w, h) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#111'
    c.translate(w / 2, h / 2)
    for (const { x, z, w, d } of cover) {
      for (const blur of [64, 24, 6]) {
        c.shadowColor = '#000d'
        c.shadowBlur = blur
        c.fillRect((x - w / 2) * 32, (-z - d / 2) * 32, w * 32, d * 32)
      }
    }
  })
  map.colorSpace = T.NoColorSpace
  return map
}

const vertex = `
attribute vec4 tint;
#ifdef BEAST
  attribute float joint;
  uniform mat4 bones[16];
  varying vec3 skinPos;
#endif
varying vec4 base;
varying vec3 pos, norm;
void main(){
  base=tint;
  mat4 pose=modelMatrix;
  #ifdef BEAST
    skinPos=position;
    pose*=bones[int(joint)];
  #endif
  norm=normalize(mat3(pose)*normal);
  pos=(pose*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`

const fragment = `
uniform sampler2D noiseTex, shadows, mirror;
#ifdef BEAST
  varying vec3 skinPos;
#endif
uniform vec2 resolution;
uniform float flash, time, hurt;
uniform vec3 muzzle, blast, blastColor;
varying vec4 base;
varying vec3 pos, norm;
float line(float x,float w){
  float aa=max(.0001,fwidth(x)*.6);
  return 1.-smoothstep(w-aa,w+aa,abs(x));
}
float sq(vec3 a){return dot(a,a);}
void main(){
  vec3 n=normalize(norm),v=cameraPosition-pos;
  float d=length(v);
  v=normalize(v);
  vec2 uv=abs(n.y)>.6?pos.xz:(abs(n.z)>.6?pos.xy:pos.zy);
  #ifdef BEAST
    uv=skinPos.xy+vec2(.34,.6)*skinPos.z;
    if(!gl_FrontFacing)n=-n;
  #endif
  #ifdef GUN
    uv*=.26;
  #endif
  vec3 fine=texture2D(noiseTex,uv*.44).rgb;
  vec3 dirt=texture2D(noiseTex,uv*.099).rgb;
  vec3 color=base.rgb;
  #if !defined(ACTOR) && !defined(FLOOR)
    vec3 etch=texture2D(noiseTex,uv*1.47).rgb;
    float wear=smoothstep(.74,.94,etch.r+.16*fine.b);
    color+=.089*wear+.19*(.5-etch.g)+.18*(.5-etch.b);
    color=mix(color,vec3(.14,.074,.031),smoothstep(.58,.82,dirt.r)*smoothstep(.61,.87,fine.r)*.78);
  #endif
  float grain=(fine.g-.5)*.18+(fine.b-.5)*.19;
  float weather=(dirt.r-.5)*.38+(fine.r-.5)*.33+grain;
  vec3 warm=vec3(1.,.31,.09), cool=vec3(.32,.831,1.);
  vec3 light=vec3(.278,.368,.427);
  float ao=base.a;
  vec3 spec=vec3(0.);
  #ifdef FLOOR
    vec2 grid=abs(mod(uv+vec2(1.5,0.),vec2(3.,2.))-vec2(1.5,1.));
    float seam=min(grid.x,grid.y);
    float lane=abs(pos.x);
    float hazard=step(.5,fract((lane+pos.z)*1.65));
    float track=line(lane-2.95,.34);
    float lip=line(lane-2.95,.37);
    float grate=step(.39,fract(uv.y*7.))*step(.1,fract(uv.x*11.));
    color=mix(color,vec3(.095,.115,.14),lip);
    color=mix(color,vec3(.21,.235,.25)*(.44+grate*.63),track);
    float stripe=max(line(lane-2.46,.058),line(lane-2.29,.016));
    stripe=max(stripe,line(lane-3.54,.131)*hazard);
    stripe=max(stripe,line(lane-1.94,.155)*line(mod(pos.z,2.)-.22,.055));
    color=mix(color,vec3(.98,.6,.112),stripe*smoothstep(.21,.58,fine.b+weather*.56));
    color*=1.-.82*line(seam,.017);
    color+=.12*line(seam-.033,.009);
    color*=1.-.65*line(length(grid-vec2(.102)),.028);
    ao=texture2D(shadows,uv/vec2(28.,40.)+.5).r*min(1.,min(14.-lane,20.-abs(pos.z)));
    vec2 st=gl_FragCoord.xy/resolution;
    float rough=.33+dirt.r*.6;
    st+=(vec2(fine.b,fine.r)-.5)*vec2(.019,.089)*rough;
    vec3 refl=texture2D(mirror,vec2(st.x,1.-st.y)).rgb;
    spec+=refl*(.16+.48*pow(1.-max(v.y,0.),3.))*(1.-track*.74)*(.38+1.24*dirt.r+grain);
    light+=cool*.15;
    weather*=1.85;
    float foot=1.-smoothstep(0.,2.31,abs(lane-4.7));
    ao*=1.-.41*foot*(1.-smoothstep(.6,2.4,abs(pos.z-5.6)));
    spec+=warm*.16*exp(-pow(abs(lane-5.)*1.3,2.))*smoothstep(4.,6.,pos.z)*dirt.r;
  #endif
  #ifdef GUN
    light=vec3(.39,.45,.56)+vec3(.83,.91,1.)*max(0.,dot(n,normalize(vec3(-.65,1.,.36))));
    light+=warm*.69*max(0.,dot(n,normalize(vec3(.6,.2,-1.))));
    float shine=max(0.,dot(reflect(-v,n),normalize(vec3(-.62,.83,-.34))));
    spec+=vec3(.79,.9,1.)*(pow(shine,18.)*.42+pow(shine,84.)*.46);
    spec+=vec3(.14,.24,.3)*pow(1.-max(0.,dot(n,v)),3.);
    light+=vec3(.36,.19,.11)*max(n.y,0.);
    light+=warm*flash*max(0.,-n.z+.24)*1.82;
    weather*=.64;
  #else
    vec3 core=vec3(0.,4.,-17.5)-pos;
    float power=130./(18.+sq(core));
    light+=warm*power*(.15+.88*max(dot(normalize(core),n),0.));
    vec3 lamp=vec3(sign(pos.x)*4.45,6.65,2.+12.*floor((pos.z+4.)/12.))-pos;
    light+=cool*34./(5.+sq(lamp))*(.19+.83*max(0.,dot(normalize(lamp),n)));
    vec3 strip=vec3(sign(pos.x)*5.23,1.6,3.83+12.*floor((pos.z+2.17)/12.))-pos;
    light+=warm*6./(1.+sq(strip))*(.23+.72*max(0.,dot(normalize(strip),n)));
    vec3 roof=vec3(0.,10.,-3.)-pos;
    light+=vec3(.7,.86,.96)*74./(9.+sq(roof))*(.16+max(0.,dot(normalize(roof),n)));
    light+=warm*flash*16./(1.+sq(muzzle-pos));
    light+=blastColor*8./(1.+sq(blast-pos));
    #ifndef FLOOR
      float fres=pow(1.-max(0.,dot(n,v)),4.);
      spec+=fres*(cool*.18+warm*power*.22);
      spec+=cool*.62*pow(max(0.,dot(reflect(-v,n),normalize(lamp))),17.);
      light*=.44+.56*smoothstep(0.,1.35,pos.y);
      float band=abs(mod(pos.z-2.+6.,12.)-6.);
      float occlusion=1.-smoothstep(0.,2.2,abs(abs(pos.x)-6.9));
      light*=1.-.35*occlusion*(1.-smoothstep(1.6,2.21,band))*(1.-smoothstep(0.,.97,abs(pos.y-5.89)));
      light+=vec3(.85,.25,.085)*max(n.y,.0)*.28;
      #ifdef ACTOR
        light+=vec3(.43,.43,.44)*(.52+.48*n.y)+vec3(.42,.18,.12)*max(n.z,0.);
        spec+=cool*.25*fres;
      #endif
    #endif
  #endif
  #ifdef BEAST
    vec3 grainMap=texture2D(noiseTex,uv*.85).rgb;
    float vein=texture2D(noiseTex,uv*.37+grainMap.rb*.064).r;
    color*=.71+.31*grainMap.g+.19*grainMap.r;
    color*=mix(vec3(1.),vec3(.71,.53,.53),1.-smoothstep(.01,.073,abs(vein-.51)));
    n=normalize(n+(grainMap-.5)*.29);
    light+=vec3(.41,.205,.14)*max(0.,dot(v,n));
    spec*=.36;
    spec+=vec3(1.,.68,.52)*pow(max(0.,dot(reflect(-v,n),normalize(v+vec3(.3,.8,.0)))),19.)*.23;
  #endif
  vec3 outColor=(color*(1.+weather)*light+spec)*ao;
  outColor=pow(max(vec3(0.),outColor),vec3(1.13));
  if(base.a>.998)outColor=base.rgb*1.28;
  outColor+=hurt*vec3(1.,.37,.14);
  #ifndef GUN
    vec3 haze=mix(vec3(.082,.207,.23),vec3(.73,.19,.041),exp(-sq((pos-vec3(0.,4.,-17.))*.074)));
    outColor=mix(outColor,haze,(1.-exp(-d*.017))*min(1.,d*.1));
  #endif
  gl_FragColor=vec4(outColor,1.);
}`

export function surfaces(mirror) {
  const uniforms = {
    noiseTex: { value: noiseMap() },
    shadows: { value: shadeMap() },
    mirror: { value: mirror },
    resolution: { value: new T.Vector2() },
    flash: { value: 0 },
    time: { value: 0 },
    hurt: { value: 0 },
    muzzle: { value: new T.Vector3() },
    blast: { value: new T.Vector3() },
    blastColor: { value: new T.Vector3() },
  }
  const material = (defines = {}) =>
    new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, defines })
  return {
    uniforms,
    world: material(),
    ground: material({ FLOOR: 1 }),
    actor: material({ ACTOR: 1 }),
    beast: (bones) =>
      new T.ShaderMaterial({
        uniforms: { ...uniforms, bones: { value: bones } },
        vertexShader: vertex,
        fragmentShader: fragment,
        side: T.DoubleSide,
        defines: { ACTOR: 1, BEAST: 1 },
      }),
    gun: material({ GUN: 1 }),
  }
}
