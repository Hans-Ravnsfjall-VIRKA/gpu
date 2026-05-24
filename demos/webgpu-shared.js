// Shared WebGPU/Three.js helpers for VIRKA demos.
// Uses three/webgpu (WebGPURenderer) which auto-falls-back to WebGL2
// when WebGPU is unavailable. TSL (Three Shading Language) node materials
// work across both backends.

import * as THREE from 'three/webgpu';

// Detect WebGPU support for a small UI hint (the renderer falls back on
// its own regardless; this is only for showing the user which backend ran).
export async function detectBackend() {
  if (typeof navigator !== 'undefined' && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    } catch (e) { /* fall through */ }
  }
  return 'webgl';
}

// Sample opaque pixels from text rendered to an offscreen canvas.
// Returns Float32Array of [x,y,z, x,y,z, ...] target positions, centered
// at origin, scaled to fit `spread` world units wide.
export function sampleText(text, opts = {}) {
  const {
    font = '700 200px Geist, sans-serif',
    spread = 14,           // world-units wide
    density = 4,           // sample every Nth pixel (lower = more particles)
    canvasW = 1600,
    canvasH = 400,
  } = opts;

  const cv = document.createElement('canvas');
  cv.width = canvasW;
  cv.height = canvasH;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#fff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvasW / 2, canvasH / 2);

  const img = ctx.getImageData(0, 0, canvasW, canvasH).data;
  const pts = [];
  for (let y = 0; y < canvasH; y += density) {
    for (let x = 0; x < canvasW; x += density) {
      const alpha = img[(y * canvasW + x) * 4 + 3];
      if (alpha > 128) {
        // Normalize to centered world coords. Flip Y (canvas y-down).
        const wx = (x / canvasW - 0.5) * spread;
        const wy = -(y / canvasH - 0.5) * spread * (canvasH / canvasW);
        pts.push(wx, wy, 0);
      }
    }
  }
  return new Float32Array(pts);
}

// Sample opaque pixels from an SVG path-based image (the VIRKA logo).
// Fetches the SVG as text, forces a white fill, and inlines it as a data
// URI so the canvas is never cross-origin tainted (getImageData stays legal).
export function sampleSVG(svgUrl, opts = {}) {
  const {
    spread = 14,
    density = 4,
    canvasW = 1600,
    canvasH = 446,    // matches logo aspect 804x224
  } = opts;

  return new Promise((resolve, reject) => {
    fetch(svgUrl)
      .then(r => r.text())
      .then(svgText => {
        // Force an explicit white fill so currentColor never resolves to
        // something invisible, and so the alpha test is reliable.
        let svg = svgText
          .replace(/fill="currentColor"/g, 'fill="#ffffff"')
          .replace(/<svg /, '<svg fill="#ffffff" ');
        const dataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

        const imgEl = new Image();
        imgEl.onload = () => {
          const cv = document.createElement('canvas');
          cv.width = canvasW;
          cv.height = canvasH;
          const ctx = cv.getContext('2d', { willReadFrequently: true });
          ctx.clearRect(0, 0, canvasW, canvasH);
          ctx.drawImage(imgEl, 0, 0, canvasW, canvasH);
          let img;
          try {
            img = ctx.getImageData(0, 0, canvasW, canvasH).data;
          } catch (e) {
            reject(e);
            return;
          }
          const pts = [];
          for (let y = 0; y < canvasH; y += density) {
            for (let x = 0; x < canvasW; x += density) {
              const alpha = img[(y * canvasW + x) * 4 + 3];
              if (alpha > 128) {
                const wx = (x / canvasW - 0.5) * spread;
                const wy = -(y / canvasH - 0.5) * spread * (canvasH / canvasW);
                pts.push(wx, wy, 0);
              }
            }
          }
          if (pts.length === 0) { reject(new Error('no opaque pixels sampled from SVG')); return; }
          resolve(new Float32Array(pts));
        };
        imgEl.onerror = () => reject(new Error('SVG image failed to load'));
        imgEl.src = dataUri;
      })
      .catch(reject);
  });
}
