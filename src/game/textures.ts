import * as THREE from 'three';

/**
 * Generates a subtle matte stone/plaster top-face texture with refined inset
 * bevel grout lines that evoke Monument Valley's clean architectural tiles.
 */
export function createTileTopTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base bright neutral white so material color tints it cleanly
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Subtle soft micro-plaster grain
  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const v = 250 + Math.floor(n * 6);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  // Crisp subtle outer seam border
  ctx.strokeStyle = 'rgba(130, 115, 130, 0.11)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  // Subtle inner highlight bevel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 4;
  ctx.strokeRect(9, 9, size - 18, size - 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a clean subtle plaster side-wall texture with hairline vertical/horizontal seams.
 */
export function createSideTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#f3eff0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Very subtle edge seam
  ctx.strokeStyle = 'rgba(110, 95, 110, 0.10)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft luminous radial glow texture for the star crystal aura,
 * keeper's floating lantern, altar beam flare, and floating dust motes.
 */
export function createGlowTexture(innerHex = '#fffdf2', midHex = '#ffe79e'): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.28, midHex);
  grad.addColorStop(0.62, 'rgba(255, 232, 168, 0.28)');
  grad.addColorStop(1, 'rgba(255, 232, 168, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the pastel dawn sky gradient backdrop matching 「回声塔」.
 */
export function createSkyBackgroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#78aec2');
  grad.addColorStop(0.28, '#95c1cf');
  grad.addColorStop(0.56, '#c1d7d7');
  grad.addColorStop(0.80, '#e5ded0');
  grad.addColorStop(1.0, '#f3e5cf');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
