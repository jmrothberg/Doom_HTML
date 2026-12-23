import * as T from './vendor/three.module.min.js'

// Transparent light shafts and drifting exhaust. Both share the surface
// noise texture. No depth writes, so smoke blends around solid objects.
export function atmosphere(scene, uniforms) {
  const plane = new T.PlaneGeometry(1, 1)
  const vertexShader = `
    varying vec2 st;
    varying float fade;
    void main(){
      st=uv;
      vec4 p=modelViewMatrix*vec4(position,1.);
      fade=smoothstep(0.,3.,-p.z);
      gl_Position=projectionMatrix*p;
    }
  `
  const fragmentShader = `
    uniform sampler2D noiseTex;
    uniform float time;
    varying vec2 st;
    varying float fade;
    void main(){
      vec2 uv=st-vec2(time*.021,time*.011);
      float clouds=texture2D(noiseTex,uv*.59).r*.64+texture2D(noiseTex,uv*1.31+time*.032).r*.36;
      #ifdef CONE
        float v=1.-st.y;
        float beam=1.-smoothstep(.02,.51,abs(st.x-.5)/(.21+.9*v));
        float streak=texture2D(noiseTex,vec2((st.x-.5)/(.21+.9*v),time*.02)).r;
        gl_FragColor=vec4(.53,.85,1.,fade*beam*pow(st.y,1.5)*(.15+.23*clouds)*(.45+streak));
      #else
        float mask=1.-smoothstep(.03,.52,length(st-.5+vec2(0.,.11)));
        float opacity=mask*smoothstep(.25,.85,clouds)*.49;
        gl_FragColor=vec4(1.,.49,.18,opacity*fade);
      #endif
    }
  `
  function mat(defines) {
    return new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      defines,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      forceSinglePass: true,
    })
  }
  const cone = mat({ CONE: 1 }),
    mist = mat({})
  for (const s of [-1, 1]) {
    for (const z of [-10, 2, 16]) {
      const shaft = new T.Mesh(plane, cone)
      shaft.position.set(s * 3.63, 3.48, z + 1.7)
      shaft.rotation.z = -s * 0.25
      shaft.scale.set(6.3, 6.48, 1)
      scene.add(shaft)
    }
    for (const z of [-14, -7, 3]) {
      const cloud = new T.Mesh(plane, mist)
      cloud.position.set(s * 4.86, 0.75, z)
      cloud.scale.set(s * 7.4, 3.74, 1)
      scene.add(cloud)
    }
  }
}
