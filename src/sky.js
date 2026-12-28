import * as THREE from 'three';

// Letní západ slunce: lehce na sever od západu (západ = -x, sever = -z).
export const SUN_DIR = new THREE.Vector3(-1, 0.103, -0.28).normalize();
export const FOG_DENSITY = 0.00094;

// Mlha se barví podle slunce a houstne v údolí. Přepisuje sdílené části shaderů,
// takže platí pro všechny materiály; musí proběhnout před prvním vykreslením.
export function installFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor;\n uniform float fogDensity;\n varying vec3 vFogRay;\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
    float fogD = length(vFogRay);
    float fogH = cameraPosition.y + vFogRay.y;
    float fogDen = fogDensity * (1.0 + 0.9 * exp(-max(fogH, 0.0) / 14.0));
    float fogF = 1.0 - exp(-fogDen * fogDen * fogD * fogD);
    float fogS = pow(max(dot(vFogRay / fogD, vec3(${SUN_DIR.toArray().map((v) => v.toFixed(4)).join(',')})), 0.0), 5.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(0.89, 0.61, 0.46), fogS * 0.65), fogF);
  #endif`;
}

export function createSky(uTime) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime, uSun: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime; uniform vec3 uSun;
      float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.3; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float y = max(d.y, 0.0); float s = max(dot(d,uSun),0.0);
        vec3 col = mix(vec3(0.95,0.47,0.32), vec3(0.24,0.27,0.48), smoothstep(0.0,0.22,y));
        col = mix(col, vec3(0.13,0.17,0.36), smoothstep(0.15,0.8,y));
        col = mix(col, vec3(1.0,0.50,0.20), pow(s,6.0)*(1.0-smoothstep(0.0,0.5,y))*0.9);
        vec2 q = d.xz/(y+0.16);
        float c = fbm(q*vec2(2.6,3.8)+uTime*0.004);
        float cover = smoothstep(0.45,0.61,c)*smoothstep(0.015,0.10,y);
        float lit = 1.0-smoothstep(0.39,0.65,fbm(q*vec2(2.6,3.8)+uTime*0.004+uSun.xz*0.32));
        vec3 cc = mix(vec3(0.155,0.122,0.20), vec3(1.45,0.64,0.38), lit*(0.35+0.65*pow(s,1.5)));
        col = mix(col, cc, cover*0.94);
        col += vec3(1.0,0.55,0.22)*(pow(s,55.0)*0.52 + pow(s,470.0)*1.8);
        col = mix(col, vec3(6.0,4.4,2.4), smoothstep(0.99975,0.99985,s));
        gl_FragColor = vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = 10; // až po neprůhledných věcech, ušetří zakryté pixely
  return sky;
}
