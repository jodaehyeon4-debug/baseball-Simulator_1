// 가상 구단 두 팀과 심판: 색, 가슴 글씨, 등 이름·번호, 모자 로고를 한 장(1024×512)에 그림
import * as THREE from 'three';

export const TEAMS = {
  home: { id: 'home', name: '섬진강 웨이브스', short: '웨이브스', mark: 'Waves', letter: 'W', main: '#12305e', accent: '#e4572e', jersey: '#ffffff', pants: '#ffffff', ink: '#12305e', edge: '#e4572e', num: '#12305e' },
  away: { id: 'away', name: '지리산 울브스', short: '울브스', mark: 'Wolves', letter: 'W', main: '#8f1d2c', accent: '#1d1f24', jersey: '#c9ccd1', pants: '#c9ccd1', ink: '#8f1d2c', edge: '#ffffff', num: '#8f1d2c' },
  ump: { id: 'ump', name: '심판', main: '#101216', accent: '#8d939c', jersey: '#2a3b57', pants: '#4a4e57', ink: '#ffffff', edge: '#101216', num: '#ffffff' },
};

function fitText(g, s, font, size, max) { g.font = font.replace('$', size); const w = g.measureText(s).width; if (w > max) { g.font = font.replace('$', Math.floor((size * max) / w)); } }

// into: 다시 칠할 텍스처(있으면 새로 만들지 않고 그 위에 그림)
export function drawDecal(team, { name = '', num = '', noFront = false } = {}, into = null) {
  const c = into ? into.image : document.createElement('canvas'); if (into) c.getContext('2d').reset(); else { c.width = 1024; c.height = 512; } const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (team.id !== 'ump') {
    // 가슴 글씨(필기체 + 꼬리)
    if (!noFront) {
      g.save(); g.translate(256, 112); g.transform(1, -0.13, 0, 1, 0, 0);
      fitText(g, team.mark, '$px Yellowtail, "Kaushan Script", cursive', 150, 292);
      for (const [w, col] of [[15, team.edge], [0, team.ink]]) {
        if (w) { g.strokeStyle = col; g.lineWidth = w; g.strokeText(team.mark, 0, 0); } else { g.fillStyle = col; g.fillText(team.mark, 0, 0); }
      }
      const tail = () => { g.beginPath(); g.moveTo(138, 38); g.quadraticCurveTo(30, 48, -126, 68); g.quadraticCurveTo(-24, 67, 44, 64); g.quadraticCurveTo(112, 58, 138, 38); g.closePath(); };
      tail(); g.strokeStyle = team.edge; g.lineWidth = 9; g.stroke(); tail(); g.fillStyle = team.ink; g.fill();
      g.restore();
      // 가슴 번호
      g.font = '70px Graduate, "Alfa Slab One", serif'; g.strokeStyle = team.edge; g.lineWidth = 8; g.strokeText(num, 344, 204); g.fillStyle = team.num; g.fillText(num, 344, 204);
    }
  }
  // 등: 이름(한글)과 번호
  g.font = '62px "Black Han Sans", SUIT, sans-serif'; g.fillStyle = team.num;
  const nm = [...name]; const gap = 14; let w = nm.reduce((s, ch) => s + g.measureText(ch).width + gap, -gap), x = 768 - w / 2; g.textAlign = 'left';
  nm.forEach((ch, i) => { const cw = g.measureText(ch).width, m = x + cw / 2 - 768; g.save(); g.translate(x + cw / 2, 96 + (m * m) / 3200); g.rotate(m / 1500); g.textAlign = 'center'; g.fillText(ch, 0, 0); g.restore(); x += cw + gap; });
  g.textAlign = 'center'; g.font = '262px Graduate, "Alfa Slab One", serif'; g.strokeStyle = team.edge; g.lineWidth = 20; g.strokeText(num, 768, 292); g.fillStyle = team.num; g.fillText(num, 768, 292);
  // 모자 로고
  if (team.letter) { g.font = '128px Graduate, serif'; g.strokeStyle = team.accent; g.lineWidth = 12; g.strokeText(team.letter, 96, 334); g.fillStyle = '#ffffff'; g.fillText(team.letter, 96, 334); }
  // 소매 패치
  g.save(); g.translate(288, 352);
  g.beginPath(); g.moveTo(0, -78); g.quadraticCurveTo(40, -58, 72, -58); g.quadraticCurveTo(76, 30, 0, 80); g.quadraticCurveTo(-76, 30, -72, -58); g.quadraticCurveTo(-40, -58, 0, -78); g.closePath();
  g.fillStyle = team.main; g.fill(); g.lineWidth = 8; g.strokeStyle = team.id === 'ump' ? '#c8ccd2' : team.accent; g.stroke();
  g.fillStyle = '#fff'; g.font = '30px "Black Han Sans", sans-serif'; g.fillText(team.id === 'ump' ? '심판' : '야구', 0, -22); g.font = '26px Graduate, serif'; g.fillText('2026', 0, 18);
  g.restore();
  if (into) { into.needsUpdate = true; return into; } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
