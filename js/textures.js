// Mope.io September 2017 - Procedural Textures
// Based on wiki research: Land (green/brown), Ocean (blue), Arctic (white/ice),
// Lava (orange + pulsing yellow), Hills (green/white/yellow per biome),
// Mud (brown with splotchy edges), Lakes (deep blue / icy blue), Beaches (yellow jagged)

const Textures = {
  cache: {},

  // Land: vibrant medium green (minimap reference)
  landPattern(ctx, size = 64) {
    const key = 'land_' + size;
    if (this.cache[key]) return this.cache[key];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    c.fillStyle = '#3d7a2e';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `hsl(${110 + Math.random() * 15}, 35%, ${28 + Math.random() * 8}%)`;
      c.fillRect(Math.random() * size, Math.random() * size, 4, 4);
    }
    const pattern = ctx.createPattern(canvas, 'repeat');
    this.cache[key] = pattern;
    return pattern;
  },

  // Ocean: darker blue (deep teal/ocean blue from minimap)
  oceanPattern(ctx, size = 64) {
    const key = 'ocean_' + size;
    if (this.cache[key]) return this.cache[key];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    const grad = c.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#1a3a5a');
    grad.addColorStop(0.5, '#152d45');
    grad.addColorStop(1, '#0f2235');
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 15; i++) {
      c.fillStyle = 'rgba(80, 150, 220, 0.12)';
      c.beginPath();
      c.arc(Math.random() * size, Math.random() * size, 2, 0, Math.PI * 2);
      c.fill();
    }
    const pattern = ctx.createPattern(canvas, 'repeat');
    this.cache[key] = pattern;
    return pattern;
  },

  // Arctic: white rectangle (minimap reference)
  arcticPattern(ctx, size = 64) {
    const key = 'arctic_' + size;
    if (this.cache[key]) return this.cache[key];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    c.fillStyle = '#f0f8ff';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 25; i++) {
      c.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.5})`;
      c.fillRect(Math.random() * size, Math.random() * size, 3, 3);
    }
    const pattern = ctx.createPattern(canvas, 'repeat');
    this.cache[key] = pattern;
    return pattern;
  },

  // Mud: medium brown circles (minimap: earthy brown)
  drawMud(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    ctx.fillStyle = '#8b7355';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a6345';
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.5;
      const dist = r * (0.7 + Math.random() * 0.3);
      const splotchR = r * (0.1 + Math.random() * 0.15);
      ctx.beginPath();
      ctx.arc(sx + Math.cos(angle) * dist, sy + Math.sin(angle) * dist, splotchR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#9a7b5a';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(sx + (Math.random() - 0.5) * r * 1.2, sy + (Math.random() - 0.5) * r * 1.2, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // Hills: Land=green, Arctic=white, Ocean=yellow (wiki)
  drawHill(ctx, x, y, radius, biome, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const colors = {
      [BIOMES.LAND]: ['#3d7a2e', '#2d5a27', '#4a8c3a'],
      [BIOMES.ARCTIC]: ['#f0f8ff', '#e0e8f0', '#d8e4f0'],
      [BIOMES.OCEAN]: ['#d4a84b', '#c49a3d', '#e0b85c'],
      [BIOMES.LAKE]: ['#3d7a2e', '#2d5a27'],
      [BIOMES.MUD]: ['#3d7a2e', '#2d5a27']
    };
    const pal = colors[biome] || colors[BIOMES.LAND];
    const grad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 0, sx, sy, r);
    grad.addColorStop(0, pal[1]);
    grad.addColorStop(0.7, pal[0]);
    grad.addColorStop(1, pal[2] || pal[0]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = biome === BIOMES.ARCTIC ? 'rgba(200,220,240,0.5)' : 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
  },

  // Rocks: distinct from hills, gray/brown
  drawRock(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const grad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 0, sx, sy, r);
    grad.addColorStop(0, '#8b8b8b');
    grad.addColorStop(0.5, '#6b6b6b');
    grad.addColorStop(1, '#4a4a4a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
  },

  // Berry bush: pink-orange dots on land (minimap: pink-orange)
  drawBerryBush(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    ctx.fillStyle = '#ff9f7a';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.1, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      ctx.fillStyle = '#ff7f50';
      ctx.beginPath();
      ctx.arc(sx + Math.cos(angle) * r * 0.55, sy + Math.sin(angle) * r * 0.55, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#e07040';
    ctx.lineWidth = 1;
    ctx.stroke();
  },

  // Ice: very light blue circles in arctic
  drawIce(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const grad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 0, sx, sy, r);
    grad.addColorStop(0, '#e0f7fa');
    grad.addColorStop(0.7, '#b0e0e6');
    grad.addColorStop(1, '#87ceeb');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  },

  // Ocean plankton bush: yellow circles in ocean (food trees)
  drawOceanPlanktonBush(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f9a825';
    ctx.lineWidth = 1;
    ctx.stroke();
  },

  // Bush: green (land), white (arctic) - walk-through vegetation
  drawBush(ctx, x, y, radius, biome, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const color = biome === BIOMES.ARCTIC ? '#e0e8f0' : '#3d7a2e';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = biome === BIOMES.ARCTIC ? '#f5f8fa' : '#4a8c3a';
    ctx.beginPath();
    ctx.arc(sx - r * 0.3, sy - r * 0.2, r * 0.6, 0, Math.PI * 2);
    ctx.arc(sx + r * 0.2, sy + r * 0.2, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  },

  // Tree: green dots (bigger circles on real map)
  drawTree(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(sx - r * 0.12, sy, r * 0.24, r * 0.9);
    ctx.fillStyle = '#3d7a2e';
    ctx.beginPath();
    ctx.arc(sx, sy - r * 0.2, r * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d7a2e';
    ctx.beginPath();
    ctx.arc(sx - r * 0.4, sy - r * 0.5, r * 0.7, 0, Math.PI * 2);
    ctx.arc(sx + r * 0.3, sy - r * 0.3, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  },

  // Lake: Land=deep blue, Arctic=lighter icy blue (wiki)
  drawLake(ctx, x, y, radius, isArctic, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const grad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 0, sx, sy, r);
    if (isArctic) {
      grad.addColorStop(0, '#87CEEB');
      grad.addColorStop(0.5, '#7ec8e3');
      grad.addColorStop(1, '#5ba3c9');
    } else {
      grad.addColorStop(0, '#2980b9');
      grad.addColorStop(0.5, '#1e5a7a');
      grad.addColorStop(1, '#163d52');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isArctic ? 'rgba(150,200,230,0.5)' : 'rgba(20,60,90,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  },

  // River: blue water
  riverPattern(ctx, size = 32) {
    const key = 'river_' + size;
    if (this.cache[key]) return this.cache[key];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    const grad = c.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#2980b9');
    grad.addColorStop(1, '#1e5a7a');
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
    c.fillStyle = 'rgba(100, 180, 255, 0.1)';
    for (let i = 0; i < 5; i++) c.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    const pattern = ctx.createPattern(canvas, 'repeat');
    this.cache[key] = pattern;
    return pattern;
  },

  // Beach: thin yellow jagged stripes, slightly darker than desert (wiki)
  beachPattern(ctx, size = 48) {
    const key = 'beach_' + size;
    if (this.cache[key]) return this.cache[key];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    c.fillStyle = '#d4a84b';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 25; i++) {
      c.fillStyle = `hsl(40, 50%, ${55 + Math.random() * 15}%)`;
      c.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    const pattern = ctx.createPattern(canvas, 'repeat');
    this.cache[key] = pattern;
    return pattern;
  },

  // Lava: vibrant orange volcano (minimap: big orange circle)
  drawLava(ctx, x, y, radius, time, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const pulse = 0.7 + Math.sin(time * 2) * 0.15;
    const grad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 0, sx, sy, r);
    grad.addColorStop(0, '#ff8c42');
    grad.addColorStop(0.3, '#ff6b35');
    grad.addColorStop(0.6, '#e55a2b');
    grad.addColorStop(1, '#c44a20');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + time * 0.5;
      const dist = r * (0.3 + Math.sin(time + i) * 0.2);
      const blobR = r * (0.08 + Math.sin(time * 1.5 + i * 2) * 0.04) * pulse;
      const g = ctx.createRadialGradient(
        sx + Math.cos(angle) * dist - blobR, sy + Math.sin(angle) * dist - blobR, 0,
        sx + Math.cos(angle) * dist, sy + Math.sin(angle) * dist, blobR
      );
      g.addColorStop(0, '#ffd54f');
      g.addColorStop(0.5, '#ffb74d');
      g.addColorStop(1, 'rgba(255, 183, 77, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(angle) * dist, sy + Math.sin(angle) * dist, blobR, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // Food: berries, mushrooms, plankton, lilypads, carrots (spec visuals)
  drawFood(ctx, x, y, type, size, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const s = size * camera.scale;

    switch (type) {
      case 'berry':
        ctx.fillStyle = '#8B0000';
        ctx.beginPath();
        ctx.arc(sx, sy, s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5d0a0a';
        ctx.lineWidth = 1;
        ctx.stroke();
        break;
      case 'redberry':
        ctx.fillStyle = '#DC143C';
        ctx.beginPath();
        ctx.arc(sx, sy, s * 0.9, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'mushroom':
        ctx.fillStyle = '#8B4513';
        ctx.beginPath();
        ctx.arc(sx, sy - s * 0.2, s * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D2691E';
        ctx.beginPath();
        ctx.arc(sx, sy, s * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(sx - s * 0.15, sy - s * 0.5, s * 0.3, s * 0.6);
        break;
      case 'redmushroom':
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(sx - s * 0.15, sy - s * 0.5, s * 0.3, s * 0.6);
        ctx.fillStyle = '#DC143C';
        ctx.beginPath();
        ctx.arc(sx, sy, s * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8B4513';
        ctx.beginPath();
        ctx.arc(sx, sy - s * 0.2, s * 0.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'plankton':
        ctx.strokeStyle = '#228B22';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, s * 1.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FFA500';
        ctx.beginPath();
        ctx.arc(sx, sy, s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D2691E';
        ctx.beginPath();
        ctx.arc(sx, sy, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'lilypad':
        ctx.fillStyle = '#228B22';
        ctx.beginPath();
        ctx.ellipse(sx, sy, s * 1.5, s * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1a5c1a';
        ctx.lineWidth = 1;
        ctx.stroke();
        break;
      case 'carrot':
        ctx.fillStyle = '#FF8C00';
        ctx.beginPath();
        ctx.moveTo(sx, sy + s);
        ctx.lineTo(sx - s * 0.5, sy - s);
        ctx.lineTo(sx, sy - s * 0.8);
        ctx.lineTo(sx + s * 0.5, sy - s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2d5a27';
        ctx.fillRect(sx - s * 0.2, sy - s * 1.1, s * 0.4, s * 0.4);
        break;
      case 'meat_small':
      case 'meat_medium':
      case 'meat_large':
        ctx.fillStyle = '#8B0000';
        ctx.beginPath();
        ctx.arc(sx, sy, s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#A52A2A';
        ctx.beginPath();
        ctx.arc(sx - s * 0.2, sy - s * 0.2, s * 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      default:
        ctx.fillStyle = '#8B0000';
        ctx.beginPath();
        ctx.arc(sx, sy, s, 0, Math.PI * 2);
        ctx.fill();
    }
  },

  // Island: sand in lake/ocean
  drawIsland(ctx, x, y, radius, camera) {
    const sx = (x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const r = radius * camera.scale;
    const grad = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.3, 0, sx, sy, r);
    grad.addColorStop(0, '#e8d4a0');
    grad.addColorStop(0.7, '#d4a84b');
    grad.addColorStop(1, '#b8953a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
};
