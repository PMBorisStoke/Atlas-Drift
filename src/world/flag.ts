import * as THREE from "three";
import { dressed } from "../render/materials";

/** Cloth on a pole. The sheet runs along x from its edge at the pole; the wind turns it, lifts it and sets it waving. */
export function banner(): THREE.MeshLambertMaterial {
  const map = stars();
  return dressed(new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: "#000", side: THREE.DoubleSide }), "flag", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform vec2 uWind;")
      .replace("#include <beginnormal_vertex>", "float blow=length(uWind); vec2 to=blow>.05?uWind/blow:vec2(1.,0.); vec3 objectNormal=vec3(-to.y,0.,to.x);")
      .replace("#include <begin_vertex>", `float seed=0.;
        #ifdef USE_INSTANCING
        seed=instanceMatrix[3].x*1.7+instanceMatrix[3].z*2.3;
        #endif
        vec3 transformed; { float x=position.x,k=x/3.,limp=1.-smoothstep(1.2,8.,blow+.8*sin(uTime*.5+seed)),t=uTime*(.6+.09*blow)+seed;
          float side=(sin(x*3.2-t*4.2+position.y)*(.2-.12*limp)+sin(x*1.3-t*1.7)*.12*limp)*k;
          float out1=x*(1.-.72*limp); vec2 g=to*out1+vec2(-to.y,to.x)*side;
          transformed=vec3(g.x,position.y-k*k*.3-x*.62*limp+sin(x*2.-t*3.)*.05*k,g.y); }`);
  });
}

function stars(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 380; c.height = 200;
  const g = c.getContext("2d")!;
  const h = 200 / 13;
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? "#f4f1ea" : "#a8243a"; g.fillRect(0, i * h, 380, h + 1); }
  g.fillStyle = "#2a3560"; g.fillRect(0, 0, 152, h * 7);
  g.fillStyle = "#fff";
  for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) {
    const x = (k + (r % 2 ? 1 : 0.5)) * 25.3, y = (r + 1) * 10.77;
    g.beginPath();
    for (let q = 0; q < 10; q++) { const a = (q * Math.PI) / 5 - Math.PI / 2, d = q % 2 ? 1.9 : 4.7; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
