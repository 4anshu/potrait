function createReveal(canvas, landscape) {
  const context = canvas.getContext('2d');
  let pattern;
  let previous;
  const stars = Array.from({ length: 22 }, (_, i) => ({
    angle: i * 2.399963,
    distance: 0.42 + (i % 7) * 0.058,
    phase: i * 1.873
  }));

  function resize(width, height, ratio) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      previous = undefined;
    }
    if (landscape.naturalWidth) {
      pattern = context.createPattern(landscape, 'repeat');
      const scale = ratio * 0.76;
      const matrix = new DOMMatrix().translate(width * 0.5 - 1132 * scale, height * 0.5 - 741 * scale);
      pattern.setTransform(matrix.scale(scale));
    }
  }

  function paint(fields, flow, ratio, reduced, subject, box) {
    if (previous) context.clearRect(previous.left, previous.top, previous.width, previous.height);
    previous = undefined;
    if (!pattern || fields[3] <= 0.001) return;

    let left = canvas.width;
    let right = 0;
    let top = canvas.height;
    let bottom = 0;
    const stretch = 1 / (1 - flow[3] * 0.24);
    const heading = Math.atan2(flow[1], flow[0]);
    for (let i = 0; i < fields.length; i += 4) {
      const x = fields[i];
      const y = fields[i + 1];
      const radius = fields[i + 2];
      const intensity = fields[i + 3];
      if (intensity < 0.003) continue;
      const extent = radius * 0.94;
      const bounds = extent * stretch;
      left = Math.min(left, x - bounds);
      right = Math.max(right, x + bounds);
      top = Math.min(top, y - bounds);
      bottom = Math.max(bottom, y + bounds);
      context.save();
      context.translate(x, y);
      context.rotate(heading);
      context.scale(stretch, 1);
      const mask = context.createRadialGradient(0, 0, 0, 0, 0, extent);
      mask.addColorStop(0, `rgba(255,255,255,${intensity})`);
      mask.addColorStop(0.42, `rgba(255,255,255,${intensity * 0.95})`);
      mask.addColorStop(0.72, `rgba(255,255,255,${intensity * 0.45})`);
      mask.addColorStop(1, 'transparent');
      context.fillStyle = mask;
      context.fillRect(-extent, -extent, extent * 2, extent * 2);
      context.restore();
    }
    left = Math.floor(left) - 3;
    top = Math.floor(top) - 3;
    previous = { left, top, width: Math.ceil(right) - left + 3, height: Math.ceil(bottom) - top + 3 };

    context.globalCompositeOperation = 'source-in';
    context.fillStyle = pattern;
    context.fillRect(left, top, previous.width, previous.height);
    context.save();
    context.beginPath();
    context.rect(left, top, previous.width, previous.height);
    context.clip();
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(subject, box.left, box.top, box.width, box.height);
    context.restore();
    context.globalCompositeOperation = 'source-atop';
    if (!reduced) {
      // Tiny glints move through the opening while the typography stays anchored.
      for (let i = 0; i < stars.length; i++) {
        const index = (i % 4) * 4;
        const x = fields[index];
        const y = fields[index + 1];
        const radius = fields[index + 2];
        const strength = fields[index + 3];
        if (strength < 0.07) continue;
        const star = stars[i];
        const pulse = Math.pow(Math.max(0, Math.sin(flow[2] * (1.2 + (i % 5) * 0.23) + star.phase)), 5);
        if (pulse < 0.1) continue;
        const angle = star.angle + flow[2] * (i % 2 ? 0.32 : -0.27);
        const distance = radius * (star.distance + 0.06 * Math.sin(flow[2] * 2 + star.phase));
        const px = x + Math.cos(angle) * distance;
        const py = y + Math.sin(angle) * distance;
        const length = ratio * (0.7 + pulse * 2.6);
        context.fillStyle = `rgba(255,224,191,${pulse * strength * 0.86})`;
        context.beginPath();
        context.moveTo(px - length, py);
        context.quadraticCurveTo(px, py, px, py - length);
        context.quadraticCurveTo(px, py, px + length, py);
        context.quadraticCurveTo(px, py, px, py + length);
        context.quadraticCurveTo(px, py, px - length, py);
        context.fill();
      }
    }
    context.globalCompositeOperation = 'source-over';
  }

  return { resize, paint };
}
