import * as THREE from "three";
import { shared } from "../render/materials";
import type { Pack } from "./pack";

/** Hills, mountains and valley floor out to the skyline, baked by tools/baker/horizon.py. */
export function horizon(p: Pack<{ r: number[]; turn: number }>, beds = false): THREE.Mesh {
  const { r, turn } = p.meta, n = r.length;
  const pos = new Float32Array(n * turn * 3), col = new Float32Array(n * turn * 3);
  // The aerial already holds shadows and haze of its own; half its contrast is kept, and our sun does the rest.
  const mean = (a: ArrayLike<number>) => { let t = 0; for (let k = 0; k < a.length; k += 7) t += a[k]; return t / (a.length / 7); };
  const level = [mean(p.arrays.r), mean(p.arrays.g), mean(p.arrays.b)].reduce((a, b) => a + b) / 3;
  const lin = (v: number) => Math.pow(Math.max(0, (level + (v - level) * 0.8) * 4 + 12) / 255, 2.2) * 0.95;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < turn; i++, k++) {
    const a = (i / turn) * Math.PI * 2;
    pos.set([Math.sin(a) * r[j], p.arrays.h[k] / 5, -Math.cos(a) * r[j]], k * 3);
    col.set([lin(p.arrays.r[k]), lin(p.arrays.g[k]), lin(p.arrays.b[k])], k * 3);
  }
  // Farthest ring first: what lies beyond the camera's reach is flattened onto the back of the scene, where only the order counts.
  const idx = new Uint32Array((n - 1) * turn * 6);
  for (let j = n - 2, o = 0; j >= 0; j--) for (let i = 0; i < turn; i++) {
    const a = j * turn + i, b = j * turn + ((i + 1) % turn), c = a + turn, d = b + turn;
    idx.set([a, b, c, b, d, c], o);
    o += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFogNear: shared.uFogNear, uFogSun: shared.uFogSun, uZenith: shared.uZenith, uSunDir: shared.uSunDir, uSnow: shared.uSnow, uBeds: { value: beds ? 1 : 0 } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFar;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFar=(modelMatrix*vec4(transformed,1.)).xyz; gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFar; uniform vec3 uFogNear,uFogSun,uZenith,uSunDir; uniform float uBeds,uSnow;\nfloat bed(float y){ float i=floor(y),f=fract(y); return mix(fract(sin(i*12.9)*4375.5),fract(sin((i+1.)*12.9)*4375.5),smoothstep(.3,.7,f)); }")
      // Rock in level beds: the same layers run around the whole canyon.
      .replace("#include <color_fragment>", "#include <color_fragment>\nif(uSnow>0.){ vec3 n=normalize(cross(dFdx(vFar),dFdy(vFar))+1e-9); float s=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.83,.88),uSnow*smoothstep(.35,.8,abs(n.y))*mix(.45,.95,smoothstep(.03,.12,s))*smoothstep(-260.,60.,vFar.y-cameraPosition.y)); }\nif(uBeds>.5){ vec3 n=normalize(cross(dFdx(vFar),dFdy(vFar))+1e-9); float s=smoothstep(.97,.8,abs(n.y)); diffuseColor.rgb*=1.+s*((bed(vFar.y*.012)-.5)*.5+(bed(vFar.y*.045+7.)-.5)*.42); }")
      .replace("#include <fog_fragment>", `{ vec3 v=vFar-cameraPosition; float d=length(v); v/=d;
        float f=1.-exp(-d*.00006*exp(-max(v.y,0.)*2.));
        vec3 air=mix(mix(uFogNear,uFogSun,pow(max(dot(v,uSunDir),0.),6.)),uZenith,.22*(1.-f)+.02); // the farthest hills take the colour of the sky behind them
        gl_FragColor.rgb=mix(gl_FragColor.rgb,air,f); }`);
  };
  m.customProgramCacheKey = () => "horizon";
  const q = new THREE.Mesh(g, m);
  q.frustumCulled = false;
  q.renderOrder = -1; // before everything else, so the town always covers it
  return q;
}
