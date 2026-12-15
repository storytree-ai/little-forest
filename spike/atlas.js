// A sprite atlas drawn at start-up, standing in for frames rendered from low-poly 3D models:
// rabbit (4 hop frames), bee (2 wing frames), flower (3 sway frames), grass tuft (3), tree (1).
// Each frame is a 64x64 cell. Returns the canvas and frame rectangles by name.

const S = 64;

function rabbit(g, f) {
  const squash = [1, 0.9, 1.08, 1][f];
  g.translate(32, 50);
  g.scale(1 / squash, squash);
  g.fillStyle = '#c9b8a6';
  g.beginPath();
  g.ellipse(0, -12, 16, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(10, -24, 9, 8, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#b5a290';
  g.beginPath();
  g.ellipse(8, -38, 3, 10, -0.2, 0, Math.PI * 2);
  g.ellipse(14, -37, 3, 10, 0.25, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(-15, -12, 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#222';
  g.beginPath();
  g.arc(14, -26, 1.6, 0, Math.PI * 2);
  g.fill();
}

function bee(g, f) {
  g.translate(32, 32);
  g.fillStyle = 'rgba(220,240,255,0.85)';
  g.beginPath();
  g.ellipse(-3, -10 + f * 3, 6, 9, -0.5 + f * 0.6, 0, Math.PI * 2);
  g.ellipse(5, -10 + f * 3, 6, 9, 0.5 - f * 0.6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f2c230';
  g.beginPath();
  g.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a2a12';
  g.fillRect(-4, -8, 3, 16);
  g.fillRect(3, -8, 3, 16);
}

function flower(g, f) {
  const lean = (f - 1) * 0.12;
  g.translate(32, 60);
  g.rotate(lean);
  g.strokeStyle = '#4f8a3a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -30);
  g.stroke();
  g.fillStyle = '#e86fa0';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    g.beginPath();
    g.ellipse(Math.cos(a) * 7, -34 + Math.sin(a) * 7, 6, 4, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ffd84a';
  g.beginPath();
  g.arc(0, -34, 4, 0, Math.PI * 2);
  g.fill();
}

function tuft(g, f) {
  const lean = (f - 1) * 3;
  g.translate(32, 58);
  g.strokeStyle = '#6aa84f';
  g.lineWidth = 3;
  for (let k = -2; k <= 2; k++) {
    g.beginPath();
    g.moveTo(k * 4, 0);
    g.quadraticCurveTo(k * 5, -10, k * 7 + lean, -22 + Math.abs(k) * 3);
    g.stroke();
  }
}

function tree(g) {
  g.translate(32, 62);
  g.fillStyle = '#7a5a3a';
  g.fillRect(-4, -16, 8, 16);
  g.fillStyle = '#3f7d4a';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.moveTo(-22 + k * 4, -12 - k * 14);
    g.lineTo(22 - k * 4, -12 - k * 14);
    g.lineTo(0, -34 - k * 14);
    g.closePath();
    g.fill();
  }
}

export function buildAtlas() {
  const layout = [
    ['rabbit', rabbit, 4],
    ['bee', bee, 2],
    ['flower', flower, 3],
    ['tuft', tuft, 3],
    ['tree', tree, 1],
  ];
  const canvas = document.createElement('canvas');
  canvas.width = S * 4;
  canvas.height = S * layout.length;
  const g = canvas.getContext('2d');
  const frames = {};
  layout.forEach(([name, draw, count], row) => {
    frames[name] = [];
    for (let f = 0; f < count; f++) {
      g.save();
      g.translate(f * S, row * S);
      draw(g, f);
      g.restore();
      frames[name].push({ x: f * S, y: row * S, w: S, h: S });
    }
  });
  return { canvas, frames, size: S };
}
