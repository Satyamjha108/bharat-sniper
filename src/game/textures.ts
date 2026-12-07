import * as THREE from 'three';

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function toRepeatTex(canvas: HTMLCanvasElement, rx: number, ry: number, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface ThemeTextures {
  asphaltMap: THREE.CanvasTexture;
  sandstoneMap: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  marbleMap: THREE.CanvasTexture;
  paverMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
}

export function createWorldTextures(isNight: boolean): ThemeTextures {
  // 1. Weathered Indian Asphalt
  const [ac, actx] = makeCanvas(512);
  actx.fillStyle = isNight ? '#1c222e' : '#2d333f';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = isNight ? 20 + Math.random() * 25 : 35 + Math.random() * 35;
    actx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    actx.fillRect(x, y, 2, 2);
  }
  const asphaltMap = toRepeatTex(ac, 6, 14);

  // 2. Red / Ochre Sandstone Masonry + Bump
  const [sc, sctx] = makeCanvas(512);
  const [sbc, sbctx] = makeCanvas(512);
  sctx.fillStyle = isNight ? '#6e322b' : '#b86843';
  sctx.fillRect(0, 0, 512, 512);
  sbctx.fillStyle = '#d0d0d0';
  sbctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw / 2);
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset;
      const by = r * rh;
      const shade = (Math.random() - 0.5) * 22;
      sctx.fillStyle = isNight
        ? `rgb(${112 + shade}, ${50 + shade * 0.4}, ${44 + shade * 0.4})`
        : `rgb(${186 + shade}, ${106 + shade * 0.6}, ${68 + shade * 0.5})`;
      sctx.fillRect(bx + 3, by + 3, cw - 6, rh - 6);
      sbctx.fillStyle = '#333333';
      sbctx.fillRect(bx, by, cw, 3);
      sbctx.fillRect(bx, by, 3, rh);
    }
  }
  const sandstoneMap = toRepeatTex(sc, 2, 2);
  const sandstoneBump = toRepeatTex(sbc, 2, 2, false);

  // 3. White Taj Marble Tiles
  const [mc, mctx] = makeCanvas(512);
  mctx.fillStyle = '#f4efe8';
  mctx.fillRect(0, 0, 512, 512);
  mctx.strokeStyle = 'rgba(180, 168, 152, 0.45)';
  mctx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    mctx.beginPath();
    mctx.moveTo(g, 0);
    mctx.lineTo(g, 512);
    mctx.stroke();
    mctx.beginPath();
    mctx.moveTo(0, g);
    mctx.lineTo(512, g);
    mctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    mctx.strokeStyle = 'rgba(160, 150, 138, 0.18)';
    mctx.lineWidth = 2;
    mctx.beginPath();
    const x0 = Math.random() * 512;
    const y0 = Math.random() * 512;
    mctx.moveTo(x0, y0);
    mctx.quadraticCurveTo(x0 + 60, y0 + 20, x0 + 120, y0 - 15);
    mctx.stroke();
  }
  const marbleMap = toRepeatTex(mc, 3, 3);

  // 4. Sandstone Sidewalk Pavers
  const [pc, pctx] = makeCanvas(512);
  pctx.fillStyle = isNight ? '#475569' : '#b78b68';
  pctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const d = (Math.random() - 0.5) * 18;
      pctx.fillStyle = isNight
        ? `rgb(${70 + d}, ${82 + d}, ${102 + d})`
        : `rgb(${182 + d}, ${138 + d}, ${102 + d})`;
      pctx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const paverMap = toRepeatTex(pc, 4, 18);

  // 5. Lawn / Park Turf
  const [gc, gctx] = makeCanvas(512);
  gctx.fillStyle = isNight ? '#1b3124' : '#3d6321';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) {
    gctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    gctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 5);
  }
  const grassMap = toRepeatTex(gc, 14, 14);

  return { asphaltMap, sandstoneMap, sandstoneBump, marbleMap, paverMap, grassMap };
}

export function createSkyDome(topColor: string, horizonColor: string, isNight: boolean): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.56, horizonColor);
  grad.addColorStop(1, horizonColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  if (isNight) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 180; i++) {
      const r = Math.random() * 1.3 + 0.3;
      ctx.globalAlpha = 0.3 + Math.random() * 0.7;
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 240, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    // Soft sun glow & horizon haze clouds
    const sunGrad = ctx.createRadialGradient(360, 175, 4, 360, 175, 110);
    sunGrad.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
    sunGrad.addColorStop(0.3, 'rgba(255, 210, 140, 0.38)');
    sunGrad.addColorStop(1, 'rgba(255, 210, 140, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(220, 40, 280, 280);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse(Math.random() * 512, 110 + Math.random() * 110, 45 + Math.random() * 60, 12 + Math.random() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(210, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }),
  );
  return dome;
}
