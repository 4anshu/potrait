const stage = document.querySelector('#stage');
const still = document.querySelector('#portrait-image');
const landscape = document.querySelector('#landscape');
const reveal = createReveal(document.querySelector('#reveal'), landscape);
const dust = createFallingDust(document.querySelector('#dust'));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 820px)');
let { canvas, renderer, mode } = createRenderer(document.querySelector('#portrait'));
stage.dataset.renderer = mode;

const cursor = { x: 0, y: 0, open: 0 };
const chaseX = gsap.quickTo(cursor, 'x', { duration: 0.16, ease: 'power3.out' });
const chaseY = gsap.quickTo(cursor, 'y', { duration: 0.16, ease: 'power3.out' });
const tails = Array.from({ length: 3 }, () => ({ x: 0, y: 0 }));
const fields = new Float32Array(16);
const flow = new Float32Array(4);

let portrait;
let subject;
let box;
let request = 0;
let started;
let lastFrame;
let ratio = 1;
let active = false;
let previousX = 0;
let previousY = 0;
let energy = 0;
let dirty = true;
let wasMoving = false;

function measure() {
  if (!portrait) return;
  ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1.25), 1.8);
  const width = Math.max(1, Math.round(stage.clientWidth * ratio));
  const height = Math.max(1, Math.round(stage.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const step = Math.max(width / portrait.width, height / portrait.height);
  const frameWidth = portrait.width * step;
  const frameHeight = portrait.height * step;
  box = {
    step, width: frameWidth, height: frameHeight,
    left: (width - frameWidth) / 2, top: (height - frameHeight) / 2
  };
  reveal.resize(width, height, ratio);
  dust.resize(width, height);
  dirty = true;
  queueDraw();
}

function updateFields(now, delta) {
  const speed = Math.hypot(cursor.x - previousX, cursor.y - previousY) / delta;
  const targetEnergy = Math.min(speed / 1.35, 1);
  energy += (targetEnergy - energy) * (1 - Math.exp(-delta / (targetEnergy > energy ? 34 : 168)));
  const velocityBlend = 1 - Math.exp(-delta / 46);
  flow[0] += (Math.max(-1, Math.min(1, (cursor.x - previousX) / delta)) - flow[0]) * velocityBlend;
  flow[1] += (Math.max(-1, Math.min(1, (cursor.y - previousY) / delta)) - flow[1]) * velocityBlend;
  flow[2] = motion.matches ? 0 : now / 1000;
  flow[3] = motion.matches ? 0 : energy;
  previousX = cursor.x;
  previousY = cursor.y;

  const radius = (mobile.matches ? 51 : 65) * ratio;
  const breath = motion.matches ? 1 : 1 + 0.045 * Math.sin(now / 310);
  const live = cursor.open > 0.002 ? cursor.open : 0;
  fields[0] = cursor.x * ratio;
  fields[1] = cursor.y * ratio;
  fields[2] = radius * breath * (0.91 + 0.13 * flow[3]);
  fields[3] = live;

  // Each sample follows the one ahead of it. Limiting the gap keeps fast strokes narrow.
  let leadX = cursor.x;
  let leadY = cursor.y;
  for (let index = 0; index < tails.length; index++) {
    const tail = tails[index];
    const follow = 1 - Math.exp(-delta / (49 + index * 18));
    const dx = leadX - tail.x;
    const dy = leadY - tail.y;
    const distance = Math.hypot(dx, dy);
    const catchUp = Math.max(follow, 1 - 30 / Math.max(1, distance));
    tail.x += dx * catchUp;
    tail.y += dy * catchUp;
    const offset = (index + 1) * 4;
    fields[offset] = tail.x * ratio;
    fields[offset + 1] = (tail.y + (index + 1) * 4.5 * flow[3]) * ratio;
    fields[offset + 2] = radius * (0.76 - index * 0.12);
    fields[offset + 3] = live * flow[3] * (0.83 - index * 0.18) * Math.min(1, distance / 12);
    leadX = tail.x;
    leadY = tail.y;
  }
}

function draw(now) {
  request = 0;
  if (!box) return;
  started ??= now;
  const elapsed = (now - started) / 1000;
  const delta = Math.max(1, Math.min(now - (lastFrame ?? now - 16), 40));
  lastFrame = now;
  updateFields(now, delta);
  const reduced = motion.matches;
  const forming = !reduced && elapsed < 4;
  const moving = fields[3] > 0;
  if (dirty || forming || moving || wasMoving) {
    reveal.paint(fields, flow, ratio, reduced, subject, box);
    renderer.draw(reduced ? 4 : Math.min(elapsed, 4), box, fields, flow);
    dirty = false;
  }
  wasMoving = moving || forming;
  const falling = dust.paint(box, fields, flow, delta, ratio, active, reduced);
  if (!document.hidden && (forming || moving || falling ||
      chaseX.tween.isActive() || chaseY.tween.isActive())) queueDraw();
}

function queueDraw() {
  if (!request) request = requestAnimationFrame(draw);
}

function setPortrait() {
  portrait = samplePortrait(still, subject, mobile.matches, mode === 'canvas');
  renderer.load(portrait);
  measure();
}

function move(event) {
  if (event.pointerType === 'touch' && !event.buttons) return;
  const x = event.clientX;
  const y = event.clientY;
  if (!active) {
    if (cursor.open < 0.02) {
      cursor.x = previousX = x;
      cursor.y = previousY = y;
      for (const tail of tails) {
        tail.x = x;
        tail.y = y;
      }
      energy = 0;
      flow.fill(0);
    }
    active = true;
    gsap.to(cursor, { open: 1, duration: 0.19, ease: 'power2.out', overwrite: 'auto', onUpdate: queueDraw });
  }
  chaseX(x, cursor.x);
  chaseY(y, cursor.y);
  queueDraw();
}

function release() {
  if (!active) return;
  active = false;
  gsap.to(cursor, { open: 0, duration: 0.49, ease: 'power3.out', overwrite: 'auto', onUpdate: queueDraw });
}

new ResizeObserver(measure).observe(stage);
mobile.addEventListener('change', () => {
  if (portrait) setPortrait();
});
motion.addEventListener('change', () => {
  dirty = true;
  queueDraw();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) queueDraw();
});
stage.addEventListener('pointermove', move);
stage.addEventListener('pointerdown', move);
stage.addEventListener('pointerleave', release);
stage.addEventListener('pointercancel', release);
stage.addEventListener('pointerup', event => {
  if (event.pointerType === 'touch') release();
});
window.addEventListener('blur', release);
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  const replacement = canvas.cloneNode(false);
  canvas.replaceWith(replacement);
  ({ canvas, renderer, mode } = createRenderer(replacement, false));
  stage.dataset.renderer = mode;
  if (portrait) setPortrait();
});

landscape.decode().then(measure).catch(error => console.error('Compliment image unavailable', error));
still.decode().then(() => {
  subject = preparePortraitSubject(still);
  dust.setSubject(subject);
  setPortrait();
  still.hidden = true;
}).catch(error => console.error('Portrait animation unavailable', error));
