/**
 * The celebration, drawn on a canvas.
 *
 * Stems grow up a night sky and open into blooms of petals, leaves and sparks.
 * The sparks gather into a word, hold, and let go as falling petals. The same
 * canvas throws a puff of petals when asked (a plant going into the cart, a
 * scratch card being opened).
 *
 * Nothing here knows about React or the shop: a caller hands over a canvas and
 * asks for a scene. Colours are the brand tokens, read from the canvas element
 * itself (.bloom-tones in index.css), so the palette lives with the rest of
 * the design. Only what is drawn moves; the page layout is never touched.
 */

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeOut = (t) => 1 - (1 - t) ** 3;

// The petal and leaf of Botanicals.jsx as unit shapes: tip up, one unit from centre to tip.
const SHAPES = {
  petal: new Path2D('M0 -1C0.51 -0.44 0.6 0.3 0 1C-0.6 0.3 -0.51 -0.44 0 -1Z'),
  leaf: new Path2D('M0 -1C-0.49 -0.55 -0.67 0.12 0 1C0.67 0.12 0.49 -0.55 0 -1Z'),
};

const TONES = ['gold', 'gold-deep', 'pink', 'pink-soft', 'blossom', 'cream', 'mint', 'sage', 'leaf', 'leaf-deep'];

/**
 * What each palette is made of. `blooms` are the kinds of flower that open in
 * the night sky; `lights` make up the word; `day` is what still reads once the
 * night has lifted and the petals are falling over cream paper.
 */
const PALETTES = {
  gold: {
    lights: ['gold', 'gold', 'gold', 'gold', 'cream'],
    blooms: [
      { petals: ['pink-soft', 'blossom'], sparks: ['gold', 'cream'] },
      { petals: ['gold', 'cream'], sparks: ['gold', 'pink-soft'] },
      { petals: ['cream', 'mint'], sparks: ['gold', 'cream'] },
    ],
    leaves: ['mint', 'sage'],
    day: { petals: ['pink', 'pink-soft', 'gold-deep'], leaves: ['leaf', 'leaf-deep'] },
  },
  rose: {
    lights: ['pink-soft', 'pink-soft', 'cream', 'blossom', 'gold'],
    blooms: [
      { petals: ['pink-soft', 'blossom'], sparks: ['cream', 'pink-soft'] },
      { petals: ['blossom', 'cream'], sparks: ['pink-soft', 'gold'] },
    ],
    leaves: ['mint', 'sage'],
    day: { petals: ['pink', 'pink-soft', 'pink'], leaves: ['leaf', 'leaf-deep'] },
  },
  leaf: {
    lights: ['gold', 'mint', 'mint', 'cream', 'sage'],
    blooms: [
      { petals: ['mint', 'sage'], sparks: ['gold', 'cream'] },
      { petals: ['gold', 'cream'], sparks: ['mint', 'gold'] },
    ],
    leaves: ['mint', 'sage'],
    day: { petals: ['leaf', 'gold-deep', 'pink'], leaves: ['leaf', 'leaf-deep'] },
  },
};

/** Where the stems rise and open, as fractions of the screen. Tall screens stack them, wide ones spread them. */
const LAUNCHES = {
  tall: [
    { at: 0, x: 0.24, y: 0.27, size: 0.95 },
    { at: 0.18, x: 0.77, y: 0.2, size: 1.05 },
    { at: 0.36, x: 0.5, y: 0.12, size: 1.2 },
    { at: 0.74, x: 0.16, y: 0.74, size: 0.8 },
    { at: 1, x: 0.84, y: 0.7, size: 0.85 },
  ],
  wide: [
    { at: 0, x: 0.17, y: 0.34, size: 1 },
    { at: 0.18, x: 0.83, y: 0.28, size: 1.05 },
    { at: 0.36, x: 0.5, y: 0.14, size: 1.15 },
    { at: 0.74, x: 0.31, y: 0.2, size: 0.8 },
    { at: 1, x: 0.69, y: 0.22, size: 0.85 },
  ],
};
const RISE = 0.6; // seconds a stem takes to grow
const READY_AT = 2.8; // when the word has formed and been read

export function createBloomShow(canvas, paletteName = 'gold') {
  const ctx = canvas.getContext('2d');
  const palette = PALETTES[paletteName] || PALETTES.gold;
  const tone = readTones(canvas);
  const sprites = new Map();

  let W = 0;
  let H = 0;
  let dpr = 1;
  let unit = 1; // sizes of petals and sparks, a little larger on larger screens
  let reach = 300; // how far a full bloom opens

  // How finely the canvas is drawn, in device pixels to one. Phones start a little softer than their screens could
  // show: lights and falling petals lose nothing by it, and it is nearly half the painting. A phone that still
  // cannot keep up is given a softer picture again, rather than a jerky one.
  let sharp = window.innerWidth < 600 ? 1.5 : 2;
  let pace = 1 / 60; // a running average of the time between frames
  let paced = 0;

  let raf = 0;
  let last = 0;
  let drawn = 0;
  let clock = 0; // seconds of show time; stands still while the tab is hidden
  let night = 0; // 1 while the curtain is down, easing to 0 as it lifts
  let lifting = false;
  let dead = false;
  let onIdle = null;

  const queue = []; // things still to happen: { at, run }
  const stars = [];
  const stems = [];
  const flashes = [];
  const sparks = [];
  const flakes = []; // petals, leaves and confetti dots
  const lights = []; // the points of the word
  let wordArt = null; // the word itself, glowing softly under its lights so it reads at a glance
  let wordOver = false; // the word has been let go, so it must not start gathering after that
  let ambientFrom = Infinity;

  function fit() {
    dpr = Math.min(window.devicePixelRatio || 1, sharp);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const short = Math.min(window.innerWidth, window.innerHeight);
    unit = clamp(short / 520, 0.85, 1.25);
    reach = clamp(short * 0.25, 92, 210);
  }

  /** A soft round glow in one colour, drawn once and stamped for every spark after that. */
  function glow(colour) {
    let sprite = sprites.get(colour);
    if (sprite) return sprite;
    sprite = document.createElement('canvas');
    sprite.width = 64;
    sprite.height = 64;
    const g = sprite.getContext('2d');
    // An alpha mask first (its colour is never seen), then the token colour poured into it.
    const fall = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fall.addColorStop(0, 'rgba(0,0,0,1)');
    fall.addColorStop(0.16, 'rgba(0,0,0,0.9)');
    fall.addColorStop(0.42, 'rgba(0,0,0,0.26)');
    fall.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fall;
    g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = colour;
    g.fillRect(0, 0, 64, 64);
    sprites.set(colour, sprite);
    return sprite;
  }

  function wake() {
    if (raf || dead) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function schedule(delay, run) {
    queue.push({ at: clock + delay, run });
    wake();
  }

  /* ------------------------------------------------------------ makers */

  function addFlake(x, y, vx, vy, options) {
    flakes.push({
      x,
      y,
      vx,
      vy,
      age: 0,
      rot: rand(0, TAU),
      spin: rand(-3, 3),
      flip: rand(0, TAU),
      flipSpeed: rand(2.5, 6),
      sway: rand(10, 34) * unit,
      ...options,
    });
  }

  function addSpark(x, y, vx, vy, options) {
    sparks.push({ x, y, vx, vy, age: 0, twinkle: rand(0, TAU), ...options });
  }

  /** A flower of light: two rings of petals opening outward, sparks between them and a few leaves. */
  function bloom(x, y, size = 1, kind = pick(palette.blooms)) {
    const r = reach * size;
    const few = W < 600 ? 0.75 : 1;
    flashes.push({ x, y, age: 0, life: 0.5, r: r * 1.5, colour: tone[kind.sparks[0]] });

    // Petals leave at one speed per ring and point outward, so for a moment they are a flower.
    const drag = 2.1;
    const rings = [
      { count: Math.round(12 * few), speed: r * drag, size: 8.5, colour: kind.petals[0], turn: 0 },
      { count: Math.round(9 * few), speed: r * drag * 0.56, size: 6.5, colour: kind.petals[1], turn: 0.5 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i += 1) {
        const a = ((i + ring.turn) / ring.count) * TAU + rand(-0.06, 0.06);
        const v = ring.speed * rand(0.93, 1.07);
        addFlake(x, y, Math.cos(a) * v, Math.sin(a) * v, {
          shape: 'petal',
          colour: tone[ring.colour],
          size: ring.size * unit * size * rand(0.9, 1.15),
          rot: a + Math.PI / 2,
          spin: rand(-0.5, 0.5),
          flipSpeed: rand(1.2, 3),
          drag,
          grav: rand(46, 78) * unit,
          life: rand(2.2, 3.3),
          settle: 0.55, // seconds before it starts to tumble like a falling petal
        });
      }
    }
    for (let i = 0; i < Math.round(4 * few); i += 1) {
      const a = rand(0, TAU);
      const v = r * drag * rand(0.3, 0.75);
      addFlake(x, y, Math.cos(a) * v, Math.sin(a) * v, {
        shape: 'leaf',
        colour: tone[pick(palette.leaves)],
        size: 6 * unit * size,
        drag,
        grav: rand(60, 90) * unit,
        life: rand(2.2, 3),
        settle: 0.4,
      });
    }
    for (let i = 0; i < Math.round(42 * few); i += 1) {
      const a = rand(0, TAU);
      const v = r * rand(0.5, 2.9);
      addSpark(x, y, Math.cos(a) * v, Math.sin(a) * v, {
        colour: tone[pick(kind.sparks)],
        size: rand(1.3, 2.6) * unit,
        drag: 2.3,
        grav: rand(50, 110) * unit,
        life: rand(0.7, 1.5),
        trail: true,
      });
    }
  }

  /** A stem that grows from the foot of the screen to (x, y), puts out leaves on the way and opens there. */
  function launch(x, y, size) {
    const fromX = x + rand(-0.12, 0.12) * W;
    stems.push({
      x0: fromX,
      y0: H + 12,
      cx: fromX + (x - fromX) * 0.25 + rand(-0.08, 0.08) * W,
      cy: H * 0.55 + y * 0.45,
      x1: x,
      y1: y,
      age: 0,
      opened: false,
      size,
      leafTone: tone[pick(palette.leaves)],
    });
  }

  /* ------------------------------------------------------------ the word */

  /** The points that spell `word`, fitted inside `box` ({ cx, cy, w, h } in canvas pixels). */
  function wordPoints(word, box) {
    const font = (px) => `400 ${px}px Fraunces, Georgia, serif`;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = font(100);
    const wide = probe.measureText(word).width || 100;
    const px = Math.max(40, Math.floor(Math.min(box.h * 0.96, (box.w / wide) * 100)));
    const w = Math.ceil((wide / 100) * px + px * 0.4);
    const h = Math.ceil(px * 1.4);

    const sheet = document.createElement('canvas');
    sheet.width = w;
    sheet.height = h;
    const g = sheet.getContext('2d', { willReadFrequently: true });
    g.font = font(px);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // A serif's hairlines are too thin to hold a row of lights, so the letters are drawn a little heavier.
    g.lineJoin = 'round';
    g.lineWidth = px * 0.05;
    g.strokeText(word, w / 2, h / 2);
    g.fillText(word, w / 2, h / 2);
    const ink = g.getImageData(0, 0, w, h).data;

    const most = W < 600 ? 430 : 640;
    let step = clamp(px / 24, 4, 11);
    let points = [];
    for (let tries = 0; tries < 12; tries += 1) {
      points = [];
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          if (ink[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 110) points.push({ x, y });
        }
      }
      if (points.length <= most) break;
      step *= 1.1;
    }
    if (points.length === 0) return { points, step, art: null };

    // Centre the letters by what was drawn, not by the font's own box.
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const dx = box.cx - (minX + maxX) / 2;
    const dy = box.cy - (minY + maxY) / 2;
    // The same letters as a soft glow, kept to draw beneath the lights.
    const art = document.createElement('canvas');
    art.width = Math.round(w * dpr);
    art.height = Math.round(h * dpr);
    const a = art.getContext('2d');
    a.scale(dpr, dpr);
    a.font = font(px);
    a.textAlign = 'center';
    a.textBaseline = 'middle';
    a.lineJoin = 'round';
    a.lineWidth = px * 0.05;
    a.fillStyle = tone.gold;
    a.strokeStyle = tone.gold;
    a.shadowColor = tone.gold;
    a.shadowBlur = px * 0.16 * dpr;
    a.strokeText(word, w / 2, h / 2);
    a.fillText(word, w / 2, h / 2);

    const loose = step * 0.12; // a little out of line, so it glitters instead of reading as a grid
    return {
      points: points.map((p) => ({ x: p.x + dx + rand(-loose, loose), y: p.y + dy + rand(-loose, loose) })),
      step,
      art: { image: art, x: dx, y: dy, w, h, gone: 0 },
    };
  }

  /** Each light leaves one of the first blooms as it opens (`from`: { x, y, at }) and flies to its place in the word. */
  function gather(word, box, from) {
    if (wordOver) return; // a visitor tapped straight through to the card before the lights set off
    const { points, step, art } = wordPoints(word, box);
    wordArt = art;
    for (const p of points) {
      const home = pick(from);
      lights.push({
        sx: home.x + rand(-30, 30),
        sy: home.y + rand(-30, 30),
        tx: p.x,
        ty: p.y,
        born: home.at + rand(0, 0.3),
        travel: rand(0.65, 0.95),
        bend: rand(-70, 70),
        size: step * rand(0.4, 0.55),
        colour: tone[pick(palette.lights)],
        twinkle: rand(0, TAU),
        speed: rand(2, 5),
      });
    }
  }

  /** The word lets go: some lights fall as petals and leaves, the rest wink out. */
  function releaseWord() {
    wordOver = true;
    for (const l of lights) {
      const k = clamp((clock - l.born) / l.travel, 0, 1);
      if (k < 0.5) continue; // still on its way: it just disappears
      const roll = Math.random();
      if (roll < 0.16) {
        const leafy = roll < 0.04;
        addFlake(l.tx, l.ty, rand(-70, 70) * unit, rand(-120, 30) * unit, {
          shape: leafy ? 'leaf' : 'petal',
          colour: tone[pick(leafy ? palette.day.leaves : palette.day.petals)],
          size: rand(5, 8.5) * unit,
          drag: 0.5,
          grav: rand(230, 380) * unit,
          life: rand(1.5, 2.5),
          settle: 0,
        });
      } else {
        addSpark(l.tx, l.ty, rand(-50, 50), rand(-70, 40), {
          colour: l.colour,
          size: l.size * 0.9,
          drag: 1.5,
          grav: 120 * unit,
          life: rand(0.35, 0.8),
        });
      }
    }
    lights.length = 0;
    if (wordArt) wordArt.gone = clock;
    wake();
  }

  /* ------------------------------------------------------------ scenes */

  /** Night: the stars come out, and from here on lights add up the way light does. */
  function sky() {
    night = 1;
    lifting = false;
    const count = W < 600 ? 34 : 56;
    while (stars.length < count) {
      stars.push({ x: rand(0, W), y: rand(0, H), r: rand(0.6, 1.5), twinkle: rand(0, TAU), speed: rand(0.7, 2.2) });
    }
    wake();
  }

  /**
   * Night falls, the stems rise and open, and the sparks gather into `word`
   * inside `box`. `onGreeting` and `onWord` say when the two lines of text
   * belong on screen; `onReady` says the word has been read and the next thing
   * (a card, or the curtain lifting) can begin. Blooms keep opening quietly
   * in the sky until lift().
   */
  function intro({ word, box, onGreeting, onReady }) {
    sky();
    wordOver = false;
    const shots = LAUNCHES[H > W ? 'tall' : 'wide'];
    for (const shot of shots) {
      schedule(shot.at, () => launch(shot.x * W, shot.y * H, shot.size));
    }
    schedule(RISE, () => onGreeting?.());
    if (word && box) {
      const firstBlooms = shots.slice(0, 3).map((shot) => ({ x: shot.x * W, y: shot.y * H, at: clock + shot.at + RISE }));
      schedule(RISE, () => gather(word, box, firstBlooms));
    }
    schedule(READY_AT, () => {
      ambientFrom = clock + 2.5;
      onReady?.();
    });
  }

  /** The curtain is lifting: lights fade, whatever is in the air falls as petals, and then the canvas is done. */
  function lift() {
    if (lifting) return;
    lifting = true;
    ambientFrom = Infinity;
    queue.length = 0;
    releaseWord();
    for (const s of stems) s.opened = true;
    wake();
  }

  /** A gift being opened: a ring of petals from (x, y) and three blooms in the sky above it. */
  function cheer(x, y) {
    puff(x, y, { amount: 34, palette: 'night', power: 1.5, around: true });
    const tall = H > W;
    const spots = tall ? [[0.2, 0.16], [0.8, 0.13], [0.5, 0.07]] : [[0.16, 0.26], [0.84, 0.22], [0.5, 0.1]];
    spots.forEach(([fx, fy], i) => schedule(0.12 + i * 0.22, () => bloom(fx * W, fy * H, 0.9 + i * 0.1)));
  }

  /**
   * A handful of petals thrown from (x, y). By day they are the tones that read
   * on paper and they are thrown upward, the way a plant lands in the cart.
   */
  function puff(x, y, { amount = 22, palette: which = 'day', power = 1, around = false } = {}) {
    const byDay = which === 'day';
    const petals = byDay ? palette.day.petals : [...palette.blooms[0].petals, 'gold'];
    const leaves = byDay ? palette.day.leaves : palette.leaves;
    for (let i = 0; i < amount; i += 1) {
      const a = around ? rand(0, TAU) : -Math.PI / 2 + rand(-1.15, 1.15);
      const v = rand(230, 560) * unit * power;
      const kind = Math.random();
      addFlake(x, y, Math.cos(a) * v, Math.sin(a) * v, {
        shape: kind < 0.6 ? 'petal' : kind < 0.82 ? 'leaf' : 'dot',
        colour: tone[kind < 0.6 ? pick(petals) : kind < 0.82 ? pick(leaves) : byDay ? 'gold-deep' : 'gold'],
        size: (kind < 0.82 ? rand(5, 8.5) : rand(2, 3.2)) * unit,
        drag: 1.7,
        grav: (around ? 520 : 1150) * unit,
        life: rand(0.9, 1.4) * (around ? 1.5 : 1),
        settle: 0,
      });
    }
    wake();
  }

  /** Gold dust under a finger that is scratching. */
  function dust(x, y) {
    for (let i = 0; i < 3; i += 1) {
      addSpark(x + rand(-8, 8), y + rand(-8, 8), rand(-60, 60), rand(-90, 30), {
        colour: tone[pick(['gold', 'gold', 'cream'])],
        size: rand(1.2, 2.4) * unit,
        drag: 1.2,
        grav: 420 * unit,
        life: rand(0.4, 0.8),
      });
    }
    wake();
  }

  /* ------------------------------------------------------------ the loop */

  function frame(now) {
    raf = 0;
    if (dead) return;
    // With only the stars out, ten pictures a second is plenty for a twinkle, and it leaves the phone free for the card.
    const starsOnly = !queue.length && !stems.length && !flashes.length && !sparks.length && !flakes.length && !lights.length && !wordArt;
    if (starsOnly && night > 0 && !lifting && now - drawn < 100) {
      raf = requestAnimationFrame(frame);
      return;
    }
    drawn = now;
    const elapsed = (now - last) / 1000;
    last = now;
    if (!starsOnly) {
      pace += (Math.min(elapsed, 0.1) - pace) * 0.08;
      paced += 1;
      // Slower than about 22 pictures a second is a phone that is struggling; a steady 30 is only a screen saving power.
      if (paced > 24 && pace > 0.045 && sharp > 1) {
        sharp = sharp > 1.5 ? 1.25 : 1;
        paced = 0;
        fit();
      }
    }
    // The show keeps time with the wall clock even on a slow phone (a long gap is a hidden tab, and is skipped);
    // only the physics is held to small steps, so nothing flies off in one jump.
    clock += Math.min(elapsed, 0.25);
    const dt = Math.min(elapsed, 0.05);

    if (lifting && night > 0) night = Math.max(0, night - dt / 0.8);

    for (let i = queue.length - 1; i >= 0; i -= 1) {
      if (queue[i].at <= clock) queue.splice(i, 1)[0].run();
    }
    // While the night lasts, a small bloom now and then keeps the sky alive without asking for attention.
    if (clock >= ambientFrom && !lifting) {
      ambientFrom = clock + rand(4.2, 6.8);
      const left = Math.random() < 0.5;
      bloom((left ? rand(0.08, 0.26) : rand(0.74, 0.92)) * W, rand(0.08, 0.2) * H, rand(0.5, 0.7));
    }

    step(dt);
    draw();

    // The night sky itself keeps the canvas alive (its stars twinkle) until it has lifted.
    if (wordArt && wordArt.gone && clock - wordArt.gone > 0.3) wordArt = null;
    const busy = queue.length || stems.length || flashes.length || sparks.length || flakes.length || lights.length || wordArt || night > 0;
    if (busy) raf = requestAnimationFrame(frame);
    else onIdle?.();
  }

  function step(dt) {
    for (let i = stems.length - 1; i >= 0; i -= 1) {
      const s = stems[i];
      s.age += dt;
      if (!s.opened && s.age >= RISE) {
        s.opened = true;
        s.age = RISE;
        if (!lifting) bloom(s.x1, s.y1, s.size);
      }
      if (s.opened && s.age > RISE + 1.1) stems.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i -= 1) {
      flashes[i].age += dt;
      if (flashes[i].age >= flashes[i].life) flashes.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.age += dt;
      if (p.age >= p.life) {
        sparks.splice(i, 1);
        continue;
      }
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = flakes.length - 1; i >= 0; i -= 1) {
      const p = flakes[i];
      p.age += dt;
      if (p.age >= p.life || p.y > H + 40) {
        flakes.splice(i, 1);
        continue;
      }
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.grav * dt;
      // Once it has stopped flying outward it tumbles and sways like something falling through air.
      const loose = clamp((p.age - p.settle) / 0.5, 0, 1);
      p.flip += p.flipSpeed * dt * loose;
      p.rot += p.spin * dt * (0.25 + loose);
      p.x += (p.vx + Math.sin(p.flip * 0.7) * p.sway * loose) * dt;
      p.y += p.vy * dt;
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (night > 0) {
      ctx.fillStyle = tone.cream;
      for (const s of stars) {
        ctx.globalAlpha = (0.2 + 0.3 * (0.5 + 0.5 * Math.sin(s.twinkle + clock * s.speed))) * night;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
    }

    for (const s of stems) drawStem(s);

    // Lights add up where they overlap, the way real ones do. On paper that would wash out, so by day they just sit on top.
    ctx.globalCompositeOperation = night > 0.5 ? 'lighter' : 'source-over';
    for (const f of flashes) {
      const k = 1 - f.age / f.life;
      ctx.globalAlpha = k * k * 0.85 * Math.max(night, 0.2);
      ctx.drawImage(glow(f.colour), f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    for (const p of sparks) {
      const k = 1 - p.age / p.life;
      const alpha = k ** 1.4 * (0.75 + 0.25 * Math.sin(p.twinkle + p.age * 22));
      if (p.trail && p.age < 0.6) {
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = p.colour;
        ctx.lineWidth = p.size * 0.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      const r = p.size * 3.4;
      ctx.globalAlpha = alpha;
      ctx.drawImage(glow(p.colour), p.x - r, p.y - r, r * 2, r * 2);
    }
    if (wordArt) {
      // The glow comes up as the lights arrive, and goes quickly when they let go.
      let home = 0;
      for (const l of lights) if (clock - l.born >= l.travel) home += 1;
      const formed = wordArt.gone ? 1 - clamp((clock - wordArt.gone) / 0.3, 0, 1) : lights.length ? (home / lights.length) ** 2 : 0;
      if (formed > 0) {
        ctx.globalAlpha = formed * 0.5;
        ctx.drawImage(wordArt.image, wordArt.x, wordArt.y, wordArt.w, wordArt.h);
      }
    }
    for (const l of lights) {
      const k = clamp((clock - l.born) / l.travel, 0, 1);
      if (k <= 0) continue;
      const e = easeOut(k);
      const arc = Math.sin(Math.PI * e) * l.bend;
      const x = l.sx + (l.tx - l.sx) * e + arc * 0.6;
      const y = l.sy + (l.ty - l.sy) * e - Math.abs(arc) * 0.4;
      const shine = 0.72 + 0.28 * Math.sin(l.twinkle + clock * l.speed);
      const r = l.size * (2.2 + (1 - e) * 2.4) * (0.92 + 0.08 * shine);
      ctx.globalAlpha = Math.min(1, k * 4) * shine;
      ctx.drawImage(glow(l.colour), x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    for (const p of flakes) {
      const fadeIn = Math.min(1, p.age / 0.08);
      const fadeOut = Math.min(1, (p.life - p.age) / (p.life * 0.3));
      ctx.globalAlpha = fadeIn * fadeOut;
      ctx.fillStyle = p.colour;
      if (p.shape === 'dot') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
        continue;
      }
      // Turning edge-on and back is what makes a flat shape read as a petal in the air.
      const turn = Math.cos(p.flip);
      const sx = p.size * (Math.abs(turn) < 0.16 ? 0.16 * Math.sign(turn || 1) : turn);
      const cos = Math.cos(p.rot);
      const sin = Math.sin(p.rot);
      ctx.setTransform(dpr * cos * sx, dpr * sin * sx, -dpr * sin * p.size, dpr * cos * p.size, dpr * p.x, dpr * p.y);
      ctx.fill(SHAPES[p.shape]);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  }

  function drawStem(s) {
    const grown = easeOut(clamp(s.age / RISE, 0, 1));
    const fade = s.opened ? clamp(1 - (s.age - RISE) / 1.1, 0, 1) : 1;
    const alpha = fade * Math.max(night, 0.001);
    if (alpha <= 0.01) return;
    const at = (t) => {
      const m = 1 - t;
      return { x: m * m * s.x0 + 2 * m * t * s.cx + t * t * s.x1, y: m * m * s.y0 + 2 * m * t * s.cy + t * t * s.y1 };
    };

    ctx.lineCap = 'round';
    ctx.strokeStyle = s.leafTone;
    ctx.lineWidth = 1.5 * unit;
    ctx.globalAlpha = alpha * 0.55;
    ctx.beginPath();
    for (let i = 0; i <= 26; i += 1) {
      const p = at((i / 26) * grown);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Pairs of leaves open where the tip has passed.
    ctx.fillStyle = s.leafTone;
    for (const place of [0.36, 0.56, 0.74]) {
      if (grown < place) continue;
      const open = easeOut(clamp((grown - place) / 0.14, 0, 1));
      const p = at(place);
      const ahead = at(place + 0.02);
      const heading = Math.atan2(ahead.y - p.y, ahead.x - p.x);
      for (const side of [-1, 1]) {
        const a = heading + Math.PI / 2 + side * 0.95;
        const size = 6.5 * unit * s.size * open;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        ctx.globalAlpha = alpha * 0.8;
        ctx.setTransform(dpr * cos * size, dpr * sin * size, -dpr * sin * size, dpr * cos * size, dpr * (p.x + Math.sin(a) * size), dpr * (p.y - Math.cos(a) * size));
        ctx.fill(SHAPES.leaf);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // The growing tip is a light of its own.
    if (!s.opened) {
      const tip = at(grown);
      const r = 9 * unit;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.drawImage(glow(tone.gold), tip.x - r, tip.y - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  function destroy() {
    dead = true;
    cancelAnimationFrame(raf);
    raf = 0;
    window.removeEventListener('resize', fit);
    queue.length = 0;
  }

  fit();
  window.addEventListener('resize', fit);

  return {
    sky,
    intro,
    lift,
    cheer,
    puff,
    dust,
    releaseWord,
    destroy,
    /** Called once nothing is left to draw. */
    set onIdle(fn) {
      onIdle = fn;
    },
  };
}

function readTones(el) {
  const css = getComputedStyle(el);
  const tones = {};
  for (const name of TONES) tones[name] = css.getPropertyValue(`--bloom-${name}`).trim() || css.color;
  return tones;
}
