import * as THREE from "three";

function canvasTex(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size = 256, repeat = 4): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function grain(ctx: CanvasRenderingContext2D, size: number, amount: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

export function grassTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#6f9a4e";
    ctx.fillRect(0, 0, size, size);
    grain(ctx, size, 18);
  }, 256, 22);
}

export function dirtTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#8d7350";
    ctx.fillRect(0, 0, size, size);
    grain(ctx, size, 16);
  }, 256, 12);
}

export function asphaltTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#4a4e55";
    ctx.fillRect(0, 0, size, size);
    grain(ctx, size, 14);
  }, 256, 8);
}

export function brickWalkTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#8d4a3a";
    ctx.fillRect(0, 0, size, size);
    const bh = 16;
    const bw = 32;
    for (let y = 0; y < size; y += bh) {
      for (let x = (y / bh) % 2 === 0 ? 0 : -bw / 2; x < size; x += bw) {
        ctx.fillStyle = `rgb(${150 + Math.random() * 28},${78 + Math.random() * 16},${62 + Math.random() * 12})`;
        ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      }
    }
  }, 256, 6);
}

export function concreteWalkTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#c8c2b6";
    ctx.fillRect(0, 0, size, size);
    grain(ctx, size, 10);
    ctx.strokeStyle = "rgba(90,86,78,0.28)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }, 256, 5);
}

export function waterTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#3d7f96";
    ctx.fillRect(0, 0, size, size);
    grain(ctx, size, 8);
  }, 256, 4);
}

export function roofTexture(kind: "shingle" | "slate"): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = kind === "slate" ? "#5c6570" : "#6e4a3a";
    ctx.fillRect(0, 0, size, size);
    const h = 12;
    for (let y = 0; y < size; y += h) {
      ctx.fillStyle = kind === "slate" ? "#6a7380" : "#7d5644";
      ctx.fillRect(0, y, size, h - 2);
    }
    grain(ctx, size, 10);
  }, 256, 3);
}

export type WallKind = "brick" | "clapboard" | "stone" | "stucco" | "painted";

export function wallTexture(kind: WallKind): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    if (kind === "brick" || kind === "painted") {
      ctx.fillStyle = kind === "painted" ? "#a85a48" : "#9c4e3c";
      ctx.fillRect(0, 0, size, size);
      const bh = 14;
      const bw = 30;
      for (let y = 0; y < size; y += bh) {
        for (let x = (y / bh) % 2 === 0 ? 0 : -bw / 2; x < size; x += bw) {
          const lift = kind === "painted" ? 18 : 0;
          ctx.fillStyle = `rgb(${148 + lift + Math.random() * 22},${72 + Math.random() * 14},${58 + Math.random() * 10})`;
          ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        }
      }
    } else if (kind === "clapboard") {
      for (let y = 0; y < size; y += 10) {
        ctx.fillStyle = y % 20 === 0 ? "#efe4d2" : "#f6eee2";
        ctx.fillRect(0, y, size, 9);
        ctx.fillStyle = "rgba(120,100,80,0.16)";
        ctx.fillRect(0, y + 8, size, 2);
      }
    } else if (kind === "stone") {
      ctx.fillStyle = "#9a9288";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = `rgb(${140 + Math.random() * 30},${132 + Math.random() * 26},${120 + Math.random() * 22})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 22 + Math.random() * 26, 14 + Math.random() * 16);
      }
    } else {
      ctx.fillStyle = "#d8cbb6";
      ctx.fillRect(0, 0, size, size);
      grain(ctx, size, 12);
    }
  }, 256, 2);
}
