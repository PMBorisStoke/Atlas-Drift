import * as THREE from "three";

function canvasTex(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size = 256, repeat = 8): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function noise(ctx: CanvasRenderingContext2D, size: number, alpha: number, color: string): void {
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 28;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 80; i++) {
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 6, 2 + Math.random() * 6);
  }
  ctx.globalAlpha = 1;
}

export function grassTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#6a9a48";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      ctx.strokeStyle = `rgba(${70 + Math.random() * 50},${110 + Math.random() * 60},${40 + Math.random() * 30},0.55)`;
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 4, y - 4 - Math.random() * 6);
      ctx.stroke();
    }
    noise(ctx, size, 0.08, "rgba(90,70,30,0.4)");
  }, 256, 18);
}

export function dirtTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#6d5a3c";
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 0.18, "rgba(40,30,18,0.5)");
  }, 256, 10);
}

export function asphaltTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#6e737c";
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 0.12, "rgba(20,20,22,0.5)");
    ctx.strokeStyle = "rgba(220,210,170,0.55)";
    ctx.setLineDash([18, 16]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
  }, 128, 1);
}

export function sidewalkTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#d2cdc3";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(90,86,80,0.45)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }, 128, 4);
}

export function waterTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, "#1d5f78");
    g.addColorStop(1, "#2f86a0");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(220,240,255,0.18)";
    for (let y = 8; y < size; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + 4, size * 0.6, y - 4, size, y);
      ctx.stroke();
    }
  }, 256, 6);
}

export function roofTexture(kind: "shingle" | "slate"): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = kind === "slate" ? "#6d7682" : "#8a5a42";
    ctx.fillRect(0, 0, size, size);
    const h = 10;
    for (let y = 0; y < size; y += h) {
      for (let x = (y / h) % 2 === 0 ? 0 : 8; x < size; x += 16) {
        ctx.fillStyle = kind === "slate" ? `rgb(${70 + Math.random() * 20},${78 + Math.random() * 18},${88 + Math.random() * 16})` : `rgb(${90 + Math.random() * 30},${60 + Math.random() * 20},${48 + Math.random() * 16})`;
        ctx.fillRect(x, y, 15, h - 1);
      }
    }
  }, 256, 3);
}

export type WallKind = "brick" | "clapboard" | "stone" | "stucco";

export function wallTexture(kind: WallKind, night: boolean): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    if (kind === "brick") {
      ctx.fillStyle = "#b85a45";
      ctx.fillRect(0, 0, size, size);
      const bh = 14;
      const bw = 28;
      for (let y = 0; y < size; y += bh) {
        for (let x = (y / bh) % 2 === 0 ? 0 : -bw / 2; x < size; x += bw) {
          ctx.fillStyle = `rgb(${168 + Math.random() * 36},${78 + Math.random() * 22},${58 + Math.random() * 16})`;
          ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        }
      }
    } else if (kind === "clapboard") {
      ctx.fillStyle = "#efe6d6";
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 12) {
        ctx.fillStyle = y % 24 === 0 ? "#e4d8c6" : "#f3eadc";
        ctx.fillRect(0, y, size, 11);
        ctx.fillStyle = "rgba(80,70,60,0.18)";
        ctx.fillRect(0, y + 10, size, 2);
      }
    } else if (kind === "stone") {
      ctx.fillStyle = "#8d8680";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgb(${120 + Math.random() * 40},${114 + Math.random() * 36},${104 + Math.random() * 30})`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 18 + Math.random() * 28, 12 + Math.random() * 18);
      }
    } else {
      ctx.fillStyle = "#cbbba4";
      ctx.fillRect(0, 0, size, size);
      noise(ctx, size, 0.1, "rgba(90,80,70,0.35)");
    }

    const cols = 4;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 18 + c * 58;
        const y = 16 + r * 58;
        ctx.fillStyle = "#3b2a22";
        ctx.fillRect(x - 3, y - 3, 34, 42);
        ctx.fillStyle = night ? "#f0c27a" : "#7ea0b8";
        ctx.fillRect(x, y, 28, 36);
        ctx.strokeStyle = "#efe6d6";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 28, 36);
        ctx.beginPath();
        ctx.moveTo(x + 14, y);
        ctx.lineTo(x + 14, y + 36);
        ctx.moveTo(x, y + 18);
        ctx.lineTo(x + 28, y + 18);
        ctx.stroke();
      }
    }
  }, 256, 1);
}

export function doorTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, size) => {
    ctx.fillStyle = "#5a3424";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#6d412c";
    ctx.fillRect(18, 12, size - 36, size - 24);
    ctx.fillStyle = "#d4b06a";
    ctx.beginPath();
    ctx.arc(size - 48, size / 2, 5, 0, Math.PI * 2);
    ctx.fill();
  }, 128, 1);
}
