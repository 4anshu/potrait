function createFallingDust(canvas) {
  const context = canvas.getContext('2d');
  const drops = [];
  let pixels;
  let width = 0;
  let height = 0;
  let budget = 0;
  let previous;

  function setSubject(subject) {
    width = subject.width;
    height = subject.height;
    pixels = subject.getContext('2d').getImageData(0, 0, width, height).data;
  }
  function resize(w, h) {
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    drops.length = 0;
    previous = undefined;
  }

  function paint(box, fields, flow, delta, ratio, active, reduced) {
    if (previous) context.clearRect(previous.x, previous.y, previous.width, previous.height);
    previous = undefined;
    if (reduced) {
      drops.length = 0;
      budget = 0;
      return;
    }
    const seconds = delta / 1000;
    if (active && pixels && fields[3] > 0.38) {
      budget += seconds * (60 + flow[3] * 170);
      while (budget >= 1 && drops.length < 170) {
        budget -= 1;
        const field = fields[7] > 0.28 && Math.random() < 0.42 ? 4 : 0;
        const angle = Math.random() * Math.PI * 2;
        const radius = fields[field + 2] * (0.37 + 0.42 * Math.random());
        const x = fields[field] + Math.cos(angle) * radius;
        const y = fields[field + 1] + Math.sin(angle) * radius;
        const tx = Math.floor((x - box.left) * width / box.width);
        const ty = Math.floor((y - box.top) * height / box.height);
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
        const index = (ty * width + tx) * 4;
        if (pixels[index + 3] < 195 || Math.max(pixels[index], pixels[index + 1], pixels[index + 2]) < 34) continue;
        drops.push({
          x, y, vx: (Math.cos(angle) * 24 + flow[0] * 19) * ratio,
          vy: (25 + Math.random() * 40) * ratio,
          age: 0, life: 0.37 + Math.random() * 0.53,
          size: (0.68 + Math.random() * 1.25) * ratio,
          color: `${Math.min(255, pixels[index] + 21)},${Math.min(255, pixels[index + 1] + 16)},${Math.min(255, pixels[index + 2] + 10)}`
        });
      }
      budget = Math.min(budget, 2);
    } else {
      budget = 0;
    }

    let left = canvas.width;
    let right = 0;
    let top = canvas.height;
    let bottom = 0;
    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      drop.age += seconds;
      if (drop.age >= drop.life) {
        drops.splice(i, 1);
        continue;
      }
      drop.vy += seconds * 219 * ratio;
      drop.vx *= Math.exp(-seconds * 2.1);
      drop.x += drop.vx * seconds;
      drop.y += drop.vy * seconds;
      const alpha = Math.min(1, drop.age * 19) * (1 - drop.age / drop.life) ** 1.1;
      const tail = Math.min(10 * ratio, drop.vy * 0.033);
      context.fillStyle = `rgba(${drop.color},${alpha * 0.86})`;
      context.fillRect(drop.x, drop.y, drop.size, drop.size);
      context.fillStyle = `rgba(${drop.color},${alpha * 0.22})`;
      context.fillRect(drop.x, drop.y - tail, Math.max(1, drop.size * 0.66), tail);
      left = Math.min(left, drop.x);
      right = Math.max(right, drop.x + drop.size);
      top = Math.min(top, drop.y - tail);
      bottom = Math.max(bottom, drop.y + drop.size);
    }
    if (drops.length) previous = { x: left - 2, y: top - 2, width: right - left + 4, height: bottom - top + 4 };
    return drops.length;
  }
  return { resize, setSubject, paint };
}
