/**
 * "The Moon Who Lost Her Glow" — the flagship starter book. A cover plus eight
 * two-page spreads, each painted as one wide 2400×1600 watercolour-and-ink
 * scene and then cut down the spine into two 1200×1600 pages (exactly like an
 * imported book scan), so the Two-Page Spread view, page-turn and Theater Mode
 * show the art the way it was composed. Every spread hides tiny details —
 * critters, named constellations, foliage texture — for the Spyglass.
 */
import { db, saveBook, uid } from '../db';
import type { Book, Page } from '../types';
import { canvasToBlob, makeCanvas, makeThumbnail, releaseCanvas } from '../../lib/image';
import {
  SERIF,
  blobPts,
  constellation,
  fireflies,
  flowers,
  foliage,
  frog,
  grass,
  ground,
  hedgehog,
  ink,
  inkBlob,
  inkHouse,
  inkTree,
  ladybug,
  lantern,
  mushroom,
  nightSky,
  owl,
  paperGrain,
  pine,
  rabbit,
  rng,
  snail,
  starDust,
  storyCard,
  tinyMouse,
  wash,
  wcShape,
  fox,
  type Ctx,
} from './kit';

export const MOON_TITLE = 'The Moon Who Lost Her Glow';

const PW = 1200; // page width
const PH = 1600; // page height
const SW = PW * 2; // spread width

const NIGHT = ['#5B6FA8', '#7D6BA0', '#3E5C8A', '#9A7FB2'];
const LEAVES = ['#3F6B4A', '#5E8C55', '#7FA35A', '#2F5640', '#93B36B'];
const FS = 40; // story text size on a 1200px page

type Side = 'left' | 'right';

/** Story card on the outer half of one page, well clear of the spine. */
function text(ctx: Ctx, side: Side, y: number, body: string) {
  const w = 700;
  const x = side === 'left' ? 90 : SW - 90 - w;
  storyCard(ctx, x, y, w, body, FS);
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

/** Wren: a small child in a yellow raincoat. (x, y) = feet. */
function wren(ctx: Ctx, r: () => number, x: number, y: number, s: number, opts: { lantern?: boolean; flip?: boolean; reach?: boolean } = {}) {
  ctx.save();
  ctx.translate(x, y);
  if (opts.flip) ctx.scale(-1, 1);
  // boots
  inkBlob(ctx, r, -s * 0.12, -s * 0.04, s * 0.1, s * 0.05, '#7A3B2E', 1.4);
  inkBlob(ctx, r, s * 0.12, -s * 0.04, s * 0.1, s * 0.05, '#7A3B2E', 1.4);
  // coat
  const coat: [number, number][] = [[-s * 0.26, -s * 0.08], [-s * 0.16, -s * 0.55], [0, -s * 0.62], [s * 0.16, -s * 0.55], [s * 0.26, -s * 0.08]];
  wcShape(ctx, r, coat, '#E9B53C', { alpha: 0.8, layers: 3, grain: 0.4 });
  ink(ctx, r, [...coat, coat[0]], 2.2);
  // buttons
  ctx.fillStyle = '#7A4B1E';
  for (const by of [0.42, 0.3, 0.18]) {
    ctx.beginPath();
    ctx.arc(s * 0.02, -s * by, s * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }
  // arm (raised when holding a lantern / reaching)
  const up = opts.lantern || opts.reach;
  const hand: [number, number] = up ? [s * 0.34, -s * 0.78] : [s * 0.3, -s * 0.22];
  ink(ctx, r, [[s * 0.12, -s * 0.5], [s * 0.26, up ? -s * 0.62 : -s * 0.36], hand], s * 0.06, '#C9952B');
  ink(ctx, r, [[s * 0.12, -s * 0.5], [s * 0.26, up ? -s * 0.62 : -s * 0.36], hand], 1.6);
  // head + hair + hood
  inkBlob(ctx, r, 0, -s * 0.74, s * 0.15, s * 0.16, '#F3D2B5', 1.8);
  wcShape(ctx, r, blobPts(r, -s * 0.02, -s * 0.84, s * 0.17, s * 0.09, 16, 0.12), '#5A3523', { alpha: 0.85, layers: 2, grain: 0.3 });
  ctx.fillStyle = '#2b1d14';
  ctx.beginPath();
  ctx.arc(s * 0.05, -s * 0.74, s * 0.016, 0, Math.PI * 2);
  ctx.arc(-s * 0.05, -s * 0.74, s * 0.016, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(220,110,90,0.35)';
  ctx.beginPath();
  ctx.arc(s * 0.09, -s * 0.69, s * 0.03, 0, Math.PI * 2);
  ctx.arc(-s * 0.09, -s * 0.69, s * 0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (opts.lantern) {
    const lx = x + (opts.flip ? -1 : 1) * s * 0.34;
    ink(ctx, r, [[lx, y - s * 0.78], [lx, y - s * 0.66]], 1.4);
    lantern(ctx, lx, y - s * 0.56, s * 0.12);
  }
}

/** The Moon, with a gentle sleepy face. glow 0..1. */
function moonFace(ctx: Ctx, r: () => number, x: number, y: number, rad: number, glow: number, awake: boolean) {
  ctx.save();
  if (glow > 0.05) {
    const g = ctx.createRadialGradient(x, y, rad * 0.8, x, y, rad * (2.2 + glow * 2.5));
    g.addColorStop(0, `rgba(255,236,190,${0.5 * glow})`);
    g.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad * 6, y - rad * 6, rad * 12, rad * 12);
  }
  const body = glow > 0.4 ? '#FFF1CC' : '#C9C3B8';
  const pts = blobPts(r, x, y, rad, rad, 32, 0.015);
  wcShape(ctx, r, pts, body, { alpha: 0.95, layers: 3, edge: 0.4, grain: 0.35 });
  // craters
  for (const [dx, dy, s] of [[-0.35, -0.3, 0.16], [0.32, -0.38, 0.1], [0.4, 0.28, 0.13], [-0.45, 0.25, 0.08]] as const) {
    wcShape(ctx, r, blobPts(r, x + dx * rad, y + dy * rad, s * rad, s * rad, 12, 0.08), '#B8A88A', { alpha: 0.25, layers: 2, edge: 0.3, grain: 0 });
  }
  ink(ctx, r, [...pts, pts[0]], 2.4, 'rgba(60,45,30,0.7)');
  // face
  const ey = y - rad * 0.05;
  if (awake) {
    for (const dx of [-0.28, 0.28]) {
      ctx.fillStyle = '#3b2a1e';
      ctx.beginPath();
      ctx.arc(x + dx * rad, ey, rad * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    ink(ctx, r, [[x - rad * 0.2, y + rad * 0.22], [x, y + rad * 0.34], [x + rad * 0.2, y + rad * 0.22]], 2.4);
  } else {
    for (const dx of [-0.28, 0.28]) ink(ctx, r, [[x + dx * rad - rad * 0.1, ey], [x + dx * rad, ey + rad * 0.07], [x + dx * rad + rad * 0.1, ey]], 2.2);
    ink(ctx, r, [[x - rad * 0.12, y + rad * 0.3], [x, y + rad * 0.26], [x + rad * 0.12, y + rad * 0.3]], 2);
  }
  ctx.fillStyle = 'rgba(230,140,120,0.28)';
  ctx.beginPath();
  ctx.arc(x - rad * 0.45, y + rad * 0.15, rad * 0.1, 0, Math.PI * 2);
  ctx.arc(x + rad * 0.45, y + rad * 0.15, rad * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function cloud(ctx: Ctx, r: () => number, x: number, y: number, s: number, color = '#8E8AA8') {
  for (let i = 0; i < 5; i++) {
    wcShape(ctx, r, blobPts(r, x + (i - 2) * s * 0.35, y + Math.abs(i - 2) * s * 0.08, s * (0.35 - Math.abs(i - 2) * 0.05), s * 0.22, 18, 0.15), color, { alpha: 0.35, layers: 3, edge: 0.5, grain: 0.3 });
  }
}

function floatingLantern(ctx: Ctx, r: () => number, x: number, y: number, s: number) {
  lantern(ctx, x, y, s);
  ink(ctx, r, [[x - s * 0.55, y], [x - s * 0.5, y + s * 0.3], [x, y + s * 0.72]], 1);
}

// ---------------------------------------------------------------------------
// Spreads (each 2400 × 1600)
// ---------------------------------------------------------------------------

type Spread = (ctx: Ctx, r: () => number) => void;

const spreads: Spread[] = [
  // 1. Hollowmere under a bright moon
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#1E2A55', '#5A5E8F', NIGHT);
    starDust(ctx, r, 0, 0, SW, 900, 420);
    constellation(ctx, [[300, 180], [380, 230], [470, 210], [520, 290], [440, 330]], 'the Kettle');
    constellation(ctx, [[1650, 150], [1720, 120], [1800, 160], [1770, 240]], 'the Sleepy Hare');
    moonFace(ctx, r, 1780, 420, 150, 1, true);
    ground(ctx, r, 0, SW, 1120, 40, PH, '#3D5A6E');
    ground(ctx, r, 0, SW, 1250, 30, PH, '#2F4A3F');
    for (const [hx, hs, wall, roof] of [[1350, 170, '#D9C7A6', '#8A3E2E'], [1600, 210, '#E2D3B5', '#4B5E7A'], [1900, 160, '#CDB99A', '#7A4A2E'], [2150, 190, '#E0CFAE', '#6B3A3A']] as const) {
      inkHouse(ctx, r, hx, 1290, hs, wall, roof, true);
    }
    inkTree(ctx, r, 1180, 1330, 420, LEAVES);
    owl(ctx, r, 1155, 1060, 34); // hiding in the tree
    grass(ctx, r, 0, SW, 1500, 60, ['#4F7A4E', '#6E9B5D', '#2F5640'], 500);
    flowers(ctx, r, 1250, 1100, 1430, 30, ['#E8A0B5', '#F2E6D0', '#B9A3E0']);
    snail(ctx, r, 2010, 1455, 30);
    tinyMouse(ctx, 1460, 1290, 14, 'zzz');
    text(ctx, 'left', 980, 'Every night, the Moon poured her silver light over the little village of Hollowmere, and everyone slept soft and safe beneath it.');
  },
  // 2. The Moon grows pale
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#141A33', '#3A3D5C', ['#4A4F70', '#5B5675']);
    starDust(ctx, r, 0, 0, SW, 900, 160);
    moonFace(ctx, r, 600, 380, 140, 0.15, false);
    cloud(ctx, r, 420, 520, 320);
    cloud(ctx, r, 900, 300, 260, '#76738F');
    cloud(ctx, r, 1900, 260, 360, '#6E6B88');
    // Wren's window (right page)
    const wx = 1700, wy = 820, ww = 460, wh = 560;
    wcShape(ctx, r, [[wx - 60, wy - 60], [wx + ww + 60, wy - 60], [wx + ww + 60, PH], [wx - 60, PH]], '#6B4A3A', { alpha: 0.85, layers: 2, grain: 0.6, sharp: true });
    const gl = ctx.createRadialGradient(wx + ww / 2, wy + wh * 0.7, 20, wx + ww / 2, wy + wh * 0.7, ww);
    gl.addColorStop(0, '#FFD58A');
    gl.addColorStop(1, '#C77A3A');
    ctx.fillStyle = gl;
    ctx.fillRect(wx, wy, ww, wh);
    wren(ctx, r, wx + ww / 2, wy + wh + 10, 470, { reach: true });
    ink(ctx, r, [[wx, wy], [wx + ww, wy], [wx + ww, wy + wh], [wx, wy + wh]], 4, '#2b1d14', true, true);
    ink(ctx, r, [[wx + ww / 2, wy], [wx + ww / 2, wy + wh * 0.45]], 3);
    ink(ctx, r, [[wx, wy + wh * 0.45], [wx + ww, wy + wh * 0.45]], 3);
    wcShape(ctx, r, [[wx - 80, wy + wh], [wx + ww + 80, wy + wh], [wx + ww + 80, wy + wh + 40], [wx - 80, wy + wh + 40]], '#8A5E44', { alpha: 0.9, layers: 2, grain: 0.5, sharp: true });
    snail(ctx, r, wx + ww - 20, wy + wh - 2, 28); // on the sill
    mushroom(ctx, r, wx + 40, wy + wh, 50, '#C8553D'); // a potted mushroom friend
    ground(ctx, r, 0, 1500, 1350, 30, PH, '#273A44');
    grass(ctx, r, 0, 1500, 1500, 50, ['#2F4A3F', '#3F5D4C'], 260);
    owl(ctx, r, 1250, 1330, 30);
    text(ctx, 'left', 1060, 'But one evening the Moon felt tired and grey. Her glow grew fainter and fainter, until she was only a pale whisper in the sky.');
  },
  // 3. Wren sets out through the meadow
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#24305E', '#7B6F9C', NIGHT);
    starDust(ctx, r, 0, 0, SW, 800, 300);
    moonFace(ctx, r, 2050, 260, 90, 0.2, false);
    constellation(ctx, [[1200 + 260, 140], [1200 + 340, 200], [1200 + 420, 180], [1200 + 470, 120]], 'the Little Boat');
    ground(ctx, r, 0, SW, 1000, 60, PH, '#4D6C77');
    ground(ctx, r, 0, SW, 1150, 50, PH, '#4C7A54', 1.3);
    for (let i = 0; i < 6; i++) pine(ctx, r, 120 + i * 180 + r() * 50, 1080 + r() * 40, 220 + r() * 80, '#2F4D45');
    grass(ctx, r, 0, SW, 1560, 140, ['#5E8C55', '#7FA35A', '#3F6B4A', '#93B36B'], 900);
    flowers(ctx, r, 0, SW, 1380, 70, ['#E8A0B5', '#F2E6D0', '#B9A3E0', '#F6C66B']);
    wren(ctx, r, 1500, 1450, 460, { lantern: true });
    fireflies(ctx, r, 1100, 900, 1200, 500, 34);
    hedgehog(ctx, r, 2050, 1490, 56);
    ladybug(ctx, r, 760, 1442, 12); // on a flower stem
    rabbit(ctx, r, 360, 1230, 60);
    text(ctx, 'left', 140, 'Wren saw the sky go dim from her window. She buttoned her yellow coat, lit her paper lantern, and tiptoed out into the meadow.');
  },
  // 4. The wise owl in the whispering wood
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#132433', '#2E4A4E', ['#2C4A50', '#3D5A55']);
    starDust(ctx, r, 0, 0, SW, 400, 120);
    for (let i = 0; i < 9; i++) pine(ctx, r, 60 + i * 290 + r() * 60, 1250 + r() * 60, 500 + r() * 200, i % 2 ? '#1F3A33' : '#27463C');
    ground(ctx, r, 0, SW, 1300, 25, PH, '#3A4E35');
    inkTree(ctx, r, 1700, 1420, 900, ['#2F5640', '#3F6B4A', '#5E8C55', '#7FA35A']);
    // the owl's branch & owl
    ink(ctx, r, [[1560, 860], [1760, 830], [1960, 860]], 10, '#4A3424');
    owl(ctx, r, 1760, 770, 120);
    wren(ctx, r, 1420, 1500, 380, { lantern: true });
    for (let i = 0; i < 9; i++) mushroom(ctx, r, 200 + r() * 2000, 1450 + r() * 110, 30 + r() * 40, r() > 0.5 ? '#C8553D' : '#D9A05B');
    foliage(ctx, r, 400, 1400, 160, LEAVES, 260);
    foliage(ctx, r, 2200, 1430, 140, LEAVES, 220);
    frog(ctx, r, 480, 1500, 50);
    fireflies(ctx, r, 0, 700, SW, 700, 40);
    snail(ctx, r, 2290, 1360, 24);
    tinyMouse(ctx, 980, 1520, 13, 'hoo?');
    text(ctx, 'left', 140, '“The Moon has given away all her light,” hooted the old owl. “Every night she shines for us. Perhaps tonight, we can shine for her.”');
  },
  // 5. The pond of reflections
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, 900, '#1B2550', '#5C6496', NIGHT);
    starDust(ctx, r, 0, 0, SW, 800, 380);
    constellation(ctx, [[400, 200], [470, 260], [560, 250], [620, 320], [700, 300]], 'the Long Heron');
    constellation(ctx, [[1700, 160], [1780, 220], [1860, 160], [1940, 220]], 'the Paper Crown');
    // pond with reflected stars
    const water = ctx.createLinearGradient(0, 900, 0, PH);
    water.addColorStop(0, '#3A4E7A');
    water.addColorStop(1, '#1E2A4A');
    ctx.fillStyle = water;
    ctx.fillRect(0, 900, SW, PH - 900);
    ctx.save();
    ctx.globalAlpha = 0.5;
    starDust(ctx, r, 0, 920, SW, 600, 220);
    ctx.restore();
    for (let i = 0; i < 26; i++) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = '#B8C4E8';
      ctx.lineWidth = 2;
      const y = 950 + r() * 620, x = r() * SW, w = 60 + r() * 200;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - 6, x + w, y);
      ctx.stroke();
      ctx.restore();
    }
    ground(ctx, r, 0, SW, 900, 22, 940, '#2F4A3F', 0.8);
    // lily pads
    for (const [lx, ly, ls] of [[700, 1250, 120], [1050, 1400, 90], [1600, 1180, 110], [1900, 1420, 140]] as const) {
      const pts = blobPts(r, lx, ly, ls, ls * 0.35, 20, 0.05);
      wcShape(ctx, r, pts, '#5E8C55', { alpha: 0.85, layers: 2, grain: 0.4 });
      ink(ctx, r, [...pts, pts[0]], 1.8);
    }
    frog(ctx, r, 1600, 1150, 70);
    flowers(ctx, r, 1880, 80, 1380, 3, ['#F2B6C6']);
    // little boat with Wren
    const bx = 640, by = 1080;
    const boat: [number, number][] = [[bx - 230, by], [bx + 230, by], [bx + 170, by + 80], [bx - 170, by + 80]];
    wcShape(ctx, r, boat, '#8A5E44', { alpha: 0.9, layers: 2, grain: 0.5, sharp: true });
    ink(ctx, r, boat, 2.6, '#2b1d14', true, true);
    wren(ctx, r, bx, by + 10, 300, { lantern: true, reach: true });
    // reflected moonlight being scooped up
    for (let i = 0; i < 6; i++) {
      const g = ctx.createRadialGradient(bx + 260 + i * 40, by + 160 + i * 20, 0, bx + 260 + i * 40, by + 160 + i * 20, 30);
      g.addColorStop(0, 'rgba(255,240,200,0.7)');
      g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx + 230 + i * 40, by + 130 + i * 20, 60, 60);
    }
    ladybug(ctx, r, 2310, 905, 10);
    text(ctx, 'right', 380, 'At the still pond, the stars lay sleeping on the water. Wren scooped up a cup of their twinkle and tucked it into her lantern.');
  },
  // 6. Friends bring their little lights
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#25305C', '#8A6F9A', NIGHT);
    starDust(ctx, r, 0, 0, SW, 700, 280);
    ground(ctx, r, 0, SW, 1050, 140, PH, '#4D6C77', 0.6);
    ground(ctx, r, 0, SW, 1200, 90, PH, '#567F57', 0.9);
    grass(ctx, r, 0, SW, 1580, 120, ['#5E8C55', '#7FA35A', '#3F6B4A'], 700);
    wren(ctx, r, 1200 + 260, 1330, 420, { lantern: true });
    fox(ctx, r, 900, 1350, 170);
    lantern(ctx, 1040, 1180, 34);
    rabbit(ctx, r, 1850, 1340, 90);
    lantern(ctx, 1940, 1220, 26);
    hedgehog(ctx, r, 650, 1430, 70);
    owl(ctx, r, 2150, 1180, 70);
    frog(ctx, r, 2050, 1470, 50);
    fireflies(ctx, r, 300, 600, 1800, 800, 60);
    mushroom(ctx, r, 420, 1480, 60, '#D9A05B');
    flowers(ctx, r, 0, SW, 1450, 50, ['#E8A0B5', '#F2E6D0', '#B9A3E0']);
    tinyMouse(ctx, 1180, 1495, 14, '+1');
    snail(ctx, r, 170, 1520, 26);
    text(ctx, 'left', 140, 'One by one, her friends came up the hill — the fox, the hedgehog, the rabbit and the frog — each carrying a small, brave light of their own.');
  },
  // 7. The lanterns rise
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#1A2250', '#7C5E8E', NIGHT);
    starDust(ctx, r, 0, 0, SW, 1100, 360);
    constellation(ctx, [[1550, 140], [1620, 100], [1700, 140], [1700, 230], [1620, 270], [1550, 230], [1550, 140]], 'the Lantern', 1.1);
    moonFace(ctx, r, 1950, 330, 130, 0.45, true);
    for (let i = 0; i < 22; i++) {
      const t = i / 22;
      floatingLantern(ctx, r, 300 + t * 1600 + (r() - 0.5) * 300, 1150 - t * 750 + (r() - 0.5) * 220, 18 + r() * 22);
    }
    ground(ctx, r, 0, SW, 1350, 50, PH, '#3C5A4B', 0.8);
    grass(ctx, r, 0, SW, 1580, 90, ['#4F7A4E', '#6E9B5D'], 500);
    wren(ctx, r, 700, 1480, 360, { reach: true });
    fox(ctx, r, 450, 1500, 110, true);
    rabbit(ctx, r, 980, 1480, 60);
    hedgehog(ctx, r, 1150, 1520, 44);
    ladybug(ctx, r, 1320, 1540, 10);
    text(ctx, 'right', 1050, 'Together they let their lanterns go. Up and up they floated, a river of warm little lights, all the way to the Moon.');
  },
  // 8. Goodnight
  (ctx, r) => {
    nightSky(ctx, r, 0, 0, SW, PH, '#1E2A55', '#6B6AA0', NIGHT);
    starDust(ctx, r, 0, 0, SW, 1000, 480);
    constellation(ctx, [[300, 160], [380, 210], [460, 180], [520, 250]], 'the Kettle');
    constellation(ctx, [[900, 120], [970, 170], [1050, 140], [1110, 200], [1080, 270]], 'the Wren');
    moonFace(ctx, r, 1820, 400, 170, 1, true);
    ground(ctx, r, 0, SW, 1150, 40, PH, '#3D5A6E');
    ground(ctx, r, 0, SW, 1280, 25, PH, '#2F4A3F');
    for (const [hx, hs, wall, roof, lit] of [[300, 170, '#D9C7A6', '#8A3E2E', false], [560, 200, '#E2D3B5', '#4B5E7A', true], [1450, 180, '#CDB99A', '#7A4A2E', false], [2150, 200, '#E0CFAE', '#6B3A3A', false]] as const) {
      inkHouse(ctx, r, hx, 1320, hs, wall, roof, lit);
    }
    inkTree(ctx, r, 1050, 1360, 380, LEAVES);
    owl(ctx, r, 1030, 1110, 30);
    wash(ctx, r, 2100, 900, 400, '#FFE6AE', 10, 0.02);
    grass(ctx, r, 0, SW, 1560, 60, ['#4F7A4E', '#6E9B5D', '#2F5640'], 500);
    fox(ctx, r, 1750, 1490, 90);
    ctx.save();
    ctx.fillStyle = 'rgba(255,240,210,0.85)';
    ctx.font = `italic 22px ${SERIF}`;
    ctx.fillText('z z z', 1820, 1400);
    ctx.restore();
    tinyMouse(ctx, 640, 1300, 13, 'night!');
    snail(ctx, r, 2280, 1520, 26);
    text(ctx, 'left', 380, 'The Moon glowed brighter than ever. “Thank you, little lights,” she smiled. And all of Hollowmere drifted off to sleep. Goodnight.');
  },
];

function paintCover(ctx: Ctx, r: () => number) {
  nightSky(ctx, r, 0, 0, PW, PH, '#1A2250', '#6B5E92', NIGHT);
  starDust(ctx, r, 0, 0, PW, 1100, 260);
  constellation(ctx, [[160, 1000], [230, 950], [310, 980], [360, 920]], 'the Little Boat');
  moonFace(ctx, r, 820, 560, 180, 0.7, false);
  for (let i = 0; i < 7; i++) floatingLantern(ctx, r, 200 + r() * 800, 700 + r() * 500, 16 + r() * 16);
  ground(ctx, r, 0, PW, 1300, 50, PH, '#3C5A4B', 0.8);
  grass(ctx, r, 0, PW, 1590, 90, ['#4F7A4E', '#6E9B5D'], 260);
  wren(ctx, r, 520, 1500, 380, { lantern: true });
  hedgehog(ctx, r, 900, 1530, 44);
  // title
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#F5EFE6';
  ctx.font = `600 96px ${SERIF}`;
  ctx.fillText('The Moon Who', PW / 2, 190);
  ctx.fillText('Lost Her Glow', PW / 2, 300);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#F2B86A';
  ctx.font = `italic 400 38px ${SERIF}`;
  ctx.fillText('a Paper Lantern bedtime story', PW / 2, 370);
  ctx.restore();
}

const toJpeg = (c: HTMLCanvasElement) => canvasToBlob(c, 'image/jpeg', 0.9);

const tick = () => new Promise((res) => setTimeout(res, 0));

/**
 * Paint and store the book. Pass `prev` to repaint an existing copy in place: it
 * keeps its id (so narration recordings stay attached), shelf position, reading
 * position and the reader's 1/2-page choice.
 */
export async function paintMoonBook(prev?: Book) {
  const id = prev?.id ?? uid();
  const pages: Page[] = [];
  const push = (blob: Blob) => pages.push({ id: uid(), bookId: id, pageIndex: pages.length, imageBlob: blob, width: PW, height: PH, filterSettings: null });

  // cover
  const cover = makeCanvas(PW, PH);
  const cctx = cover.getContext('2d') as Ctx;
  const cr = rng(4242);
  paintCover(cctx, cr);
  paperGrain(cctx, PW, PH, cr);
  push(await toJpeg(cover));
  const coverBlob = await makeThumbnail(cover, PW, PH);
  releaseCanvas(cover);
  await tick();

  const wide = makeCanvas(SW, PH);
  const half = makeCanvas(PW, PH);
  const wctx = wide.getContext('2d') as Ctx;
  const hctx = half.getContext('2d') as Ctx;
  for (let i = 0; i < spreads.length; i++) {
    const r = rng(1000 + i * 977);
    wctx.save();
    wctx.clearRect(0, 0, SW, PH);
    spreads[i](wctx, r);
    wctx.restore();
    paperGrain(wctx, SW, PH, r);
    for (const sx of [0, PW]) {
      hctx.clearRect(0, 0, PW, PH);
      hctx.drawImage(wide, sx, 0, PW, PH, 0, 0, PW, PH);
      push(await toJpeg(half));
    }
    await tick();
  }
  releaseCanvas(wide);
  releaseCanvas(half);

  const book: Book = {
    id,
    title: MOON_TITLE,
    author: 'Paper Lantern',
    coverBlob,
    aspectRatio: PW / PH,
    pageCount: pages.length,
    currentPage: prev && prev.pageCount === pages.length ? prev.currentPage : 0,
    spreadMode: prev?.spreadMode ?? 'auto',
    coverSolo: true,
    createdAt: prev?.createdAt ?? Date.now() - 11,
    updatedAt: prev?.updatedAt,
    isStarter: true,
    source: 'starter',
    tags: prev?.tags ?? ['bedtime'],
    isFavorite: prev?.isFavorite ?? false,
    lastReadAt: prev?.lastReadAt,
  };
  await db.transaction('rw', db.books, db.pages, db.voiceovers, async () => {
    if (prev) {
      await db.pages.where('bookId').equals(id).delete();
      // Recordings only still match their pages if the page count is unchanged.
      if (prev.pageCount !== pages.length) await db.voiceovers.where('bookId').equals(id).delete();
    }
    await saveBook(book, pages);
  });
}
