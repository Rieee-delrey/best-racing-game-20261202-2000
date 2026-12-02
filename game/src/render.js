// The renderer: a static track layer baked once per track (sand, asphalt,
// curbs, start line, boost pads, cacti, rocks and grandstands), then the
// live layer each frame (skid marks, particles, cars) and the HUD (lap,
// speed, position, minimap, boost meter, countdown, title and results).
// The camera follows the player's car without rotating, so the track reads
// the same way in every screenshot.

import { CARS, FIELD, LAPS, PALETTE, TRACKS } from './config.js';
import { formatTime } from './race.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const VIEW_W = 1280;
const VIEW_H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track, random) {
  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  layer.width = FIELD.width;
  layer.height = FIELD.height;
  bakeLayer(layer.getContext('2d'), track, random);

  function bakeLayer(g, track, random) {
    const def = track.def;
    // Sand with speckles.
    g.fillStyle = def.sand;
    g.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = random() < 0.5 ? def.sandDark : def.sand;
      g.globalAlpha = 0.25 + random() * 0.3;
      const r = 1 + random() * 3;
      g.beginPath();
      g.arc(random() * FIELD.width, random() * FIELD.height, r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // Decorations, kept off the asphalt.
    const spots = [];
    for (let i = 0; i < 90; i += 1) {
      const x = 80 + random() * (FIELD.width - 160);
      const y = 80 + random() * (FIELD.height - 160);
      const near = track.nearest(x, y, 0);
      if (Math.abs(near.lateral) < track.halfWidth + 70) continue;
      spots.push({ x, y, kind: random() });
    }
    for (const s of spots) {
      if (s.kind < 0.45) {
        // Cactus.
        g.fillStyle = '#3d7a4a';
        roundRect(g, s.x - 5, s.y - 26, 10, 30, 5);
        g.fill();
        roundRect(g, s.x - 16, s.y - 16, 11, 6, 3);
        g.fill();
        roundRect(g, s.x + 5, s.y - 20, 11, 6, 3);
        g.fill();
      } else if (s.kind < 0.8) {
        // Rock.
        g.fillStyle = def.rock;
        g.beginPath();
        g.moveTo(s.x - 14, s.y + 8);
        g.lineTo(s.x - 6, s.y - 10);
        g.lineTo(s.x + 10, s.y - 8);
        g.lineTo(s.x + 16, s.y + 8);
        g.closePath();
        g.fill();
      } else {
        // Tire stack.
        g.fillStyle = '#22242a';
        for (let k = 0; k < 3; k += 1) {
          g.beginPath();
          g.arc(s.x + (k - 1) * 12, s.y, 11, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#33363e';
        }
      }
    }
    // Grandstands near the start line.
    const start = track.pointAt(0);
    const nx = -Math.sin(start.angle);
    const ny = Math.cos(start.angle);
    for (let side = -1; side <= 1; side += 2) {
      const gx = start.x + nx * side * (track.halfWidth + 120);
      const gy = start.y + ny * side * (track.halfWidth + 120);
      g.save();
      g.translate(gx, gy);
      g.rotate(start.angle);
      g.fillStyle = '#5d6d7e';
      g.fillRect(-90, -34, 180, 68);
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 12; c += 1) {
          g.fillStyle = ['#e74c3c', '#f1c40f', '#3498db', '#ecf0f1'][(r * 12 + c) % 4];
          g.fillRect(-82 + c * 14, -26 + r * 20, 9, 12);
        }
      }
      g.restore();
    }
    // Asphalt: dark border, then the road, then the centre dashes.
    const trace = () => {
      g.beginPath();
      g.moveTo(track.xs[0], track.ys[0]);
      for (let i = 1; i < track.count; i += 1) g.lineTo(track.xs[i], track.ys[i]);
      g.closePath();
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';
    trace();
    g.strokeStyle = '#23262e';
    g.lineWidth = track.def.width + 18;
    g.stroke();
    trace();
    g.strokeStyle = PALETTE.asphalt;
    g.lineWidth = track.def.width;
    g.stroke();
    trace();
    g.strokeStyle = PALETTE.asphaltLight;
    g.lineWidth = track.def.width - 24;
    g.stroke();
    // Curbs on the sharp corners: red and white blocks along both edges.
    for (let i = 0; i < track.count; i += 6) {
      if (track.curve[i] < 0.007) continue;
      const p = track.pointAt(track.cum[i]);
      const ex = -Math.sin(p.angle);
      const ey = Math.cos(p.angle);
      const along = ((i / 6) | 0) % 2 === 0 ? PALETTE.curbA : PALETTE.curbB;
      g.fillStyle = along;
      for (const side of [-1, 1]) {
        const cx = p.x + ex * side * (track.halfWidth - 4);
        const cy = p.y + ey * side * (track.halfWidth - 4);
        g.save();
        g.translate(cx, cy);
        g.rotate(p.angle);
        g.fillRect(-7, -7, 14, 14);
        g.restore();
      }
    }
    // Edge lines and centre dashes.
    trace();
    g.strokeStyle = PALETTE.edge;
    g.lineWidth = 3;
    g.setLineDash([]);
    g.stroke();
    trace();
    g.strokeStyle = PALETTE.dash;
    g.lineWidth = 4;
    g.setLineDash([26, 34]);
    g.stroke();
    g.setLineDash([]);
    // Checkered start line.
    g.save();
    g.translate(start.x, start.y);
    g.rotate(start.angle + Math.PI / 2);
    const hw = track.halfWidth;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        g.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f6fa';
        g.fillRect(-hw + (c * hw * 2) / 8, -14 + r * 14, (hw * 2) / 8, 14);
      }
    }
    g.restore();
    // Boost pads: glowing chevrons across the road.
    for (const pad of track.pads) {
      const p = track.pointAt(pad.s);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.angle);
      g.fillStyle = PALETTE.boost;
      g.globalAlpha = 0.85;
      for (let k = -1; k <= 1; k += 1) {
        g.beginPath();
        g.moveTo(k * 26 - 12, -track.halfWidth + 12);
        g.lineTo(k * 26 + 12, 0);
        g.lineTo(k * 26 - 12, track.halfWidth - 12);
        g.lineTo(k * 26 - 2, 0);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 1;
      g.restore();
    }
  }

  function drawCar(g, car, isPlayer, time) {
    const def = car.def;
    g.save();
    g.translate(car.x, car.y);
    g.rotate(car.angle);
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(2, 4, 19, 11, 0, 0, Math.PI * 2);
    g.fill();
    // Body: a wedge-nosed racer, each car its own silhouette.
    g.fillStyle = def.dark;
    roundRect(g, -17, -9, 34, 18, 6);
    g.fill();
    g.fillStyle = def.color;
    g.beginPath();
    g.moveTo(18, 0);
    g.lineTo(8, -8);
    g.lineTo(-14, -8);
    g.lineTo(-17, 0);
    g.lineTo(-14, 8);
    g.lineTo(8, 8);
    g.closePath();
    g.fill();
    // Windshield and rear wing.
    g.fillStyle = '#1b2a3a';
    g.beginPath();
    g.moveTo(6, -6);
    g.lineTo(0, -6);
    g.lineTo(-2, 6);
    g.lineTo(6, 6);
    g.closePath();
    g.fill();
    g.fillStyle = def.dark;
    g.fillRect(-18, -11, 4, 22);
    // Number roundel.
    g.fillStyle = '#f5f6fa';
    g.beginPath();
    g.arc(-6, 0, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111111';
    g.font = 'bold 8px ' + 'system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(car.number), -6, 0.5);
    // Boost flame.
    if (car.boostTime > 0) {
      g.fillStyle = Math.floor(time * 18) % 2 === 0 ? '#00d2ff' : '#ffa502';
      g.beginPath();
      g.moveTo(-18, -5);
      g.lineTo(-30 - Math.random() * 8, 0);
      g.lineTo(-18, 5);
      g.closePath();
      g.fill();
    }
    // Player marker: a white ring so the eye finds your car in the pack.
    if (isPlayer) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 24, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  function drawMinimap(g, state, x, y, w, h) {
    g.fillStyle = PALETTE.hudPanel;
    roundRect(g, x, y, w, h, 8);
    g.fill();
    const pad = 14;
    const sx = (w - pad * 2) / FIELD.width;
    const sy = (h - pad * 2) / FIELD.height;
    const s = Math.min(sx, sy);
    const ox = x + (w - FIELD.width * s) / 2;
    const oy = y + (h - FIELD.height * s) / 2;
    const track = state.track;
    g.beginPath();
    for (let i = 0; i < track.count; i += 8) {
      const px = ox + track.xs[i] * s;
      const py = oy + track.ys[i] * s;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.strokeStyle = '#d1d8e0';
    g.lineWidth = 5;
    g.stroke();
    for (const car of state.cars) {
      g.fillStyle = car === state.cars[0] ? '#ffffff' : car.def.color;
      g.beginPath();
      g.arc(ox + car.x * s, oy + car.y * s, car === state.cars[0] ? 5 : 3.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = PALETTE.hudMuted;
    g.font = '11px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText(state.track.def.name.toUpperCase(), x + 10, y + 16);
  }

  function panel(g, x, y, w, h) {
    g.fillStyle = PALETTE.hudPanel;
    roundRect(g, x, y, w, h, 10);
    g.fill();
  }

  function drawHud(g, state) {
    const race = state.race.state;
    const player = state.cars[0];
    const pos = race.positions.indexOf(0) + 1;
    const lap = Math.min(race.laps[0] + 1, LAPS);
    g.textBaseline = 'alphabetic';
    // Lap + track, top left.
    panel(g, 16, 14, 250, 74);
    g.fillStyle = PALETTE.hudMuted;
    g.font = 'bold 12px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillText(state.track.def.name.toUpperCase(), 30, 36);
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 34px system-ui, sans-serif';
    g.fillText(`LAP ${lap}/${LAPS}`, 30, 70);
    g.fillStyle = PALETTE.hudMuted;
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText(`BEST ${formatTime(race.bestLap[0])}`, 252, 36);
    // Position + time, top centre.
    panel(g, VIEW_W / 2 - 110, 14, 220, 74);
    g.fillStyle = PALETTE.hudAccent;
    g.font = 'bold 40px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(`P${pos}`, VIEW_W / 2 - 30, 66);
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 22px system-ui, sans-serif';
    g.fillText(`/ ${state.cars.length}`, VIEW_W / 2 + 38, 66);
    g.fillStyle = PALETTE.hudMuted;
    g.font = '13px system-ui, sans-serif';
    g.fillText(formatTime(race.time), VIEW_W / 2, 82);
    // Speed + boost, top right.
    panel(g, VIEW_W - 266, 14, 250, 74);
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 40px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText(String(Math.round(Math.abs(player.speed) * 3.6)), VIEW_W - 66, 66);
    g.fillStyle = PALETTE.hudMuted;
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillText('km/h', VIEW_W - 30, 66);
    g.fillStyle = '#2f3542';
    roundRect(g, VIEW_W - 252, 74, 222, 8, 4);
    g.fill();
    g.fillStyle = player.boostTime > 0 ? PALETTE.boost : PALETTE.hudAccent;
    roundRect(g, VIEW_W - 252, 74, 222 * Math.max(player.boostMeter, player.boostTime > 0 ? 1 : 0), 8, 4);
    g.fill();
    // Gap to the car ahead, bottom left.
    const ahead = pos > 1 ? state.cars[race.positions[pos - 2]] : null;
    if (ahead) {
      const gap = Math.max(0, (ahead.raceProgress - player.raceProgress) / Math.max(20, Math.abs(player.speed)));
      panel(g, 16, VIEW_H - 58, 250, 44);
      g.fillStyle = PALETTE.hudMuted;
      g.font = '13px system-ui, sans-serif';
      g.textAlign = 'left';
      g.fillText(`GAP TO P${pos - 1}   +${gap.toFixed(1)}s`, 30, VIEW_H - 30);
    }
    // Minimap, bottom right.
    drawMinimap(g, state, VIEW_W - 236, VIEW_H - 158, 220, 144);
    // Drift hint while the meter is full.
    if (player.boostMeter > 0.85) {
      g.fillStyle = PALETTE.boost;
      g.font = 'bold 18px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('BOOST READY — release drift!', VIEW_W / 2, VIEW_H - 24);
    }
  }

  function drawCountdown(g, race) {
    const left = Math.ceil(race.countdown);
    g.fillStyle = 'rgba(8, 10, 16, 0.45)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 3; i += 1) {
      const cx = VIEW_W / 2 + (i - 1) * 90;
      const lit = left <= 3 - i;
      g.fillStyle = lit ? '#ff4757' : '#2f3542';
      g.beginPath();
      g.arc(cx, 300, 34, 0, Math.PI * 2);
      g.fill();
      if (lit) {
        g.fillStyle = 'rgba(255, 71, 87, 0.22)';
        g.beginPath();
        g.arc(cx, 300, 38, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(left > 0 ? String(left) : 'GO!', VIEW_W / 2, 430);
  }

  function drawTitle(g, state, selection) {
    g.fillStyle = 'rgba(10, 8, 6, 0.82)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = PALETTE.title;
    g.font = 'bold 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('DUSTLINE', VIEW_W / 2, 110);
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 64px system-ui, sans-serif';
    g.fillText('GRAND PRIX', VIEW_W / 2, 178);
    g.fillStyle = PALETTE.hudMuted;
    g.font = '18px system-ui, sans-serif';
    g.fillText('Three laps. Seven rivals. One dusty crown.', VIEW_W / 2, 214);
    // Track cards.
    for (let i = 0; i < TRACKS.length; i += 1) {
      const x = 150 + i * 340;
      const y = 250;
      const sel = selection.track === i;
      g.fillStyle = sel ? 'rgba(255, 165, 2, 0.18)' : PALETTE.hudPanel;
      roundRect(g, x, y, 300, 150, 12);
      g.fill();
      if (sel) {
        g.strokeStyle = PALETTE.hudAccent;
        g.lineWidth = 3;
        roundRect(g, x, y, 300, 150, 12);
        g.stroke();
      }
      const t = TRACKS[i];
      g.strokeStyle = '#d1d8e0';
      g.lineWidth = 6;
      g.beginPath();
      const pts = t.points;
      const minX = Math.min(...pts.map((p) => p[0]));
      const maxX = Math.max(...pts.map((p) => p[0]));
      const minY = Math.min(...pts.map((p) => p[1]));
      const maxY = Math.max(...pts.map((p) => p[1]));
      const s = Math.min(260 / (maxX - minX), 80 / (maxY - minY));
      for (let k = 0; k < pts.length; k += 1) {
        const px = x + 20 + (pts[k][0] - minX) * s;
        const py = y + 22 + (pts[k][1] - minY) * s;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
      g.fillStyle = PALETTE.hudText;
      g.font = 'bold 17px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(t.name, x + 150, y + 122);
      g.fillStyle = PALETTE.hudMuted;
      g.font = '13px system-ui, sans-serif';
      g.fillText(t.desc, x + 150, y + 142);
    }
    // Car cards.
    for (let i = 0; i < CARS.length; i += 1) {
      const x = 150 + i * 255;
      const y = 430;
      const sel = selection.car === i;
      g.fillStyle = sel ? 'rgba(255, 165, 2, 0.18)' : PALETTE.hudPanel;
      roundRect(g, x, y, 225, 110, 12);
      g.fill();
      if (sel) {
        g.strokeStyle = PALETTE.hudAccent;
        g.lineWidth = 3;
        roundRect(g, x, y, 225, 110, 12);
        g.stroke();
      }
      const c = CARS[i];
      g.fillStyle = c.color;
      roundRect(g, x + 22, y + 18, 54, 22, 8);
      g.fill();
      g.fillStyle = '#111111';
      g.font = 'bold 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(c.name.toUpperCase(), x + 49, y + 34);
      g.fillStyle = PALETTE.hudText;
      g.font = 'bold 15px system-ui, sans-serif';
      g.fillText(c.name, x + 112, y + 34);
      g.fillStyle = PALETTE.hudMuted;
      g.font = '12px system-ui, sans-serif';
      g.fillText(`Top ${Math.round(c.top * 3.6)} km/h`, x + 112, y + 56);
      g.fillText(c.desc, x + 112, y + 76);
    }
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('← → track      ↑ ↓ car      ENTER to race', VIEW_W / 2, 590);
    g.fillStyle = PALETTE.hudMuted;
    g.font = '15px system-ui, sans-serif';
    g.fillText('Arrows / WASD drive · Space drifts · P pauses · boost pads and drift boosts stretch your top speed', VIEW_W / 2, 622);
    if (state.best !== null && state.best !== undefined) {
      g.fillText(`Best lap here: ${formatTime(state.best)}`, VIEW_W / 2, 652);
    }
  }

  function drawResults(g, state) {
    const race = state.race.state;
    g.fillStyle = 'rgba(10, 8, 6, 0.82)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const playerPos = race.positions.indexOf(0) + 1;
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 44px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(playerPos === 1 ? 'YOU WIN THE GRAND PRIX!' : `FINISHED P${playerPos}`, VIEW_W / 2, 96);
    g.fillStyle = PALETTE.hudMuted;
    g.font = '16px system-ui, sans-serif';
    g.fillText(`${state.track.def.name} · ${formatTime(race.time)} · Best lap ${formatTime(race.bestLap[0])}`, VIEW_W / 2, 128);
    const x = VIEW_W / 2 - 320;
    let y = 170;
    g.font = 'bold 15px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillStyle = PALETTE.hudMuted;
    g.fillText('POS', x, y);
    g.fillText('DRIVER', x + 70, y);
    g.fillText('CAR', x + 260, y);
    g.fillText('BEST LAP', x + 400, y);
    g.fillText('TIME', x + 520, y);
    y += 12;
    for (let p = 0; p < state.cars.length; p += 1) {
      const i = race.positions[p];
      const car = state.cars[i];
      y += 36;
      if (i === 0) {
        g.fillStyle = 'rgba(255, 165, 2, 0.16)';
        roundRect(g, x - 12, y - 24, 640, 32, 8);
        g.fill();
      }
      g.fillStyle = i === 0 ? PALETTE.hudAccent : PALETTE.hudText;
      g.font = 'bold 17px system-ui, sans-serif';
      g.fillText(`P${p + 1}`, x, y);
      g.fillStyle = car.def.color;
      g.beginPath();
      g.arc(x + 52, y - 6, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = PALETTE.hudText;
      g.fillText(car.driver, x + 70, y);
      g.fillText(car.def.name, x + 260, y);
      g.fillText(formatTime(race.bestLap[i]), x + 400, y);
      g.fillText(race.finishTime[i] === null ? '—' : formatTime(race.finishTime[i]), x + 520, y);
    }
    g.fillStyle = PALETTE.hudText;
    g.font = 'bold 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('ENTER to race again', VIEW_W / 2, y + 64);
  }

  function draw(state, screen, selection, time) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const player = state.cars[0];
    // Camera follows the player, clamped to the world.
    const camX = Math.max(0, Math.min(FIELD.width - VIEW_W, player.x - VIEW_W / 2));
    const camY = Math.max(0, Math.min(FIELD.height - VIEW_H, player.y - VIEW_H / 2));
    ctx.save();
    ctx.translate(-camX, -camY);
    ctx.drawImage(layer, 0, 0);
    // Skid marks, fading with age.
    for (const s of state.skids) {
      if (s.life <= 0) continue;
      ctx.strokeStyle = `rgba(20, 20, 24, ${0.5 * (s.life / s.max)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    // Particles.
    for (const p of state.particles) {
      if (p.life <= 0) continue;
      const a = p.life / p.max;
      ctx.fillStyle = p.kind === 'smoke' ? `rgba(210,210,210,${0.5 * a})`
        : p.kind === 'dust' ? `rgba(201,160,106,${0.55 * a})`
        : p.kind === 'spark' ? `rgba(255,165,2,${0.9 * a})`
        : `rgba(0,210,255,${0.8 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    // Cars, rivals first so the player draws on top.
    for (let i = state.cars.length - 1; i >= 0; i -= 1) {
      drawCar(ctx, state.cars[i], i === 0, time);
    }
    ctx.restore();
    // Screen-space HUD and overlays.
    if (screen === SCREEN_PLAY) {
      drawHud(ctx, state);
      if (state.race.state.phase === 0) drawCountdown(ctx, state.race.state);
    } else if (screen === SCREEN_TITLE) {
      drawTitle(ctx, state, selection);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(ctx, state);
      ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 52px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.fillText('P to resume', VIEW_W / 2, VIEW_H / 2 + 40);
    } else if (screen === SCREEN_OVER) {
      drawResults(ctx, state);
    }
  }

  return { draw, layer };
}
