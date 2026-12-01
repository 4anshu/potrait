const PARTICLE_STRIDE = 8;
const VERTEX = `
attribute vec2 a_position;
attribute vec3 a_color;
attribute vec2 a_random;
attribute float a_subject;
uniform vec2 u_fit;
uniform vec2 u_anchor;
uniform float u_time;
uniform float u_size;
uniform vec2 u_viewport;
uniform vec4 u_fields[4];
uniform vec4 u_flow;
varying vec4 v_color;
void main() {
  vec2 center = vec2(0.02, 0.17);
  vec2 relative = a_position - center;
  float distanceFromFace = length(relative * vec2(0.83, 1.1));
  float arrival = clamp(distanceFromFace * 0.57 + a_random.x * 0.29, 0.0, 1.0);
  float expansion = smoothstep(arrival * 0.65, 2.10 + arrival * 0.53, u_time);
  float settle = smoothstep(0.78 + arrival * 0.52, 2.40 + arrival * 0.67, u_time);
  float visible = smoothstep(arrival * 1.13, arrival * 1.13 + 0.47, u_time);
  float angle = a_random.x * 6.283 + 0.75 * (1.0 - expansion);
  vec2 drift = vec2(cos(angle), sin(angle)) * (0.055 + 0.22 * a_random.y);
  vec2 tremor = vec2(sin(u_time * 9.0 + a_random.y * 44.0), cos(u_time * 7.0 + a_random.x * 41.0));
  vec2 position = center + relative * mix(0.20, 1.0, expansion);
  position += (drift + tremor * 0.018) * (1.0 - settle);
  vec2 screen = position * u_fit + u_anchor;
  vec2 pixel = (screen * vec2(0.5, -0.5) + 0.5) * u_viewport;
  vec2 push = vec2(0.0);
  float opening = 0.0;
  float glint = 0.0;
  vec2 axis = u_flow.xy / max(length(u_flow.xy), 0.001);
  for (int index = 0; index < 4; index++) {
    vec4 field = u_fields[index];
    field.w *= a_subject;
    vec2 delta = pixel - field.xy;
    vec2 shaped = delta - axis * dot(delta, axis) * (0.24 * u_flow.w);
    if (field.w > 0.002 && dot(shaped, shaped) < field.z * field.z) {
      float distanceToField = length(shaped);
      float r = distanceToField / field.z;
      float influence = (1.0 - smoothstep(0.10, 1.0, r)) * field.w;
      vec2 direction = normalize(delta + vec2(cos(angle), sin(angle)) * 0.001);
      vec2 tangent = vec2(-direction.y, direction.x);
      float ripple = sin(19.0 * r - u_flow.z * 11.0 + a_random.x * 2.0 + float(index));
      float phase = fract(u_flow.z * (0.89 + a_random.y * 0.45) + a_random.x);
      float slip = phase * phase * (1.0 - smoothstep(0.72, 1.0, phase));
      vec2 displacement = direction * (0.30 + 0.12 * a_random.y)
                        + tangent * ripple * 0.10
                        + vec2(-u_flow.x * 0.08 + ripple * 0.038, 0.15 + slip * 0.88);
      push += displacement * (field.z * influence);
      opening = max(opening, (1.0 - smoothstep(0.18, 0.71, r)) * field.w);
      float edge = smoothstep(0.36, 0.59, r) * (1.0 - smoothstep(0.59, 0.95, r));
      glint = max(glint, edge * pow(max(0.0, ripple), 3.0) * field.w);
    }
  }
  push /= max(1.0, length(push) / max(1.0, u_fields[0].z * 0.62));
  screen += push * vec2(2.0, -2.0) / u_viewport;
  gl_Position = vec4(screen, 0.0, 1.0);
  float flash = (1.0 - settle) * (0.28 + a_random.y * 0.52);
  float twinkle = 0.97 + 0.03 * sin(u_time * 1.5 + a_random.x * 71.0);
  gl_PointSize = u_size * mix(1.32, 1.05, settle) * mix(0.82, 1.16, a_random.y);
  vec3 color = mix(a_color, vec3(1.0, 0.76, 0.57), flash * 0.25);
  color = mix(color, vec3(1.0, 0.82, 0.66), glint * 0.21);
  gl_PointSize *= 1.0 + glint * 0.12;
  v_color = vec4(color, visible * twinkle * (1.0 - opening * 0.99));
}`;
const FRAGMENT = `
precision mediump float;
varying vec4 v_color;
void main() {
  float radius = length(gl_PointCoord - vec2(0.5));
  float core = 1.0 - smoothstep(0.32, 0.51, radius);
  gl_FragColor = vec4(v_color.rgb, v_color.a * core);
}`;

function compile(gl, kind, source) {
  const shader = gl.createShader(kind);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function webglRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) throw new Error('WebGL unavailable');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, size, offset] of [['a_position', 2, 0], ['a_color', 3, 8], ['a_random', 2, 20], ['a_subject', 1, 28]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, PARTICLE_STRIDE * 4, offset);
  }
  const fit = gl.getUniformLocation(program, 'u_fit');
  const anchor = gl.getUniformLocation(program, 'u_anchor');
  const size = gl.getUniformLocation(program, 'u_size');
  const time = gl.getUniformLocation(program, 'u_time');
  const viewport = gl.getUniformLocation(program, 'u_viewport');
  const fieldsUniform = gl.getUniformLocation(program, 'u_fields[0]');
  const flowUniform = gl.getUniformLocation(program, 'u_flow');
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let count = 0;
  return {
    load(portrait) {
      gl.bufferData(gl.ARRAY_BUFFER, portrait.points, gl.STATIC_DRAW);
      count = portrait.points.length / PARTICLE_STRIDE;
    },
    draw(seconds, box, fields, flow) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(fit, box.width / canvas.width, box.height / canvas.height);
      gl.uniform2f(anchor, ((box.left + box.width * 0.5) / canvas.width) * 2 - 1,
        1 - ((box.top + box.height * 0.5) / canvas.height) * 2);
      gl.uniform1f(size, box.step);
      gl.uniform1f(time, seconds);
      gl.uniform2f(viewport, canvas.width, canvas.height);
      gl.uniform4fv(fieldsUniform, fields);
      gl.uniform4fv(flowUniform, flow);
      gl.drawArrays(gl.POINTS, 0, count);
    }
  };
}

function smoothRange(value, low, high) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function canvasRenderer(canvas) {
  const context = canvas.getContext('2d');
  const surface = document.createElement('canvas');
  const dots = surface.getContext('2d');
  const background = document.createElement('canvas');
  const backgroundDots = background.getContext('2d');
  let portrait;
  let cachedStep = 0;
  let colors;
  function plot(target, color, x, y, radius) {
    target.fillStyle = color;
    target.beginPath();
    target.arc(x, y, radius, 0, Math.PI * 2);
    target.fill();
  }
  return {
    load(value) {
      portrait = value;
      cachedStep = 0;
      const points = portrait.points;
      colors = Array.from({ length: points.length / PARTICLE_STRIDE }, (_, index) => {
        const i = index * PARTICLE_STRIDE;
        return `rgb(${points[i + 2] * 255} ${points[i + 3] * 255} ${points[i + 4] * 255})`;
      });
    },
    draw(seconds, box, fields, flow) {
      const points = portrait.points;
      if (cachedStep !== box.step) {
        cachedStep = box.step;
        surface.width = Math.ceil(box.width);
        surface.height = Math.ceil(box.height);
        background.width = surface.width;
        background.height = surface.height;
        for (let i = 0; i < points.length; i += PARTICLE_STRIDE) {
          const x = (points[i] + 1) * box.width / 2;
          const y = (1 - points[i + 1]) * box.height / 2;
          const color = colors[i / PARTICLE_STRIDE];
          const radius = box.step * (0.34 + points[i + 6] * 0.12);
          plot(dots, color, x, y, radius);
          if (!points[i + 7]) plot(backgroundDots, color, x, y, radius);
        }
      }
      context.clearRect(0, 0, canvas.width, canvas.height);
      const progress = Math.min(seconds / 2.8, 1);
      const scale = 0.2 + 0.8 * (1 - (1 - progress) ** 2);
      context.globalAlpha = progress;
      const width = box.width * scale;
      const height = box.height * scale;
      const left = box.left + (box.width - width) / 2;
      const top = box.top + (box.height - height) / 2;
      context.drawImage(surface, left, top, width, height);
      if (fields[3] <= 0.002) return;

      // Keep the cached portrait and redraw only the region reached by the wake.
      let minX = canvas.width;
      let maxX = 0;
      let minY = canvas.height;
      let maxY = 0;
      const padding = box.step * 2;
      const movement = Math.max(0.001, Math.hypot(flow[0], flow[1]));
      const axisX = flow[0] / movement;
      const axisY = flow[1] / movement;
      const stretch = 1 / (1 - flow[3] * 0.24);
      context.save();
      for (let f = 0; f < fields.length; f += 4) {
        if (fields[f + 3] <= 0.002) continue;
        const x = fields[f];
        const y = fields[f + 1];
        const edge = fields[f + 2] * stretch + padding;
        minX = Math.min(minX, x - edge);
        maxX = Math.max(maxX, x + edge);
        minY = Math.min(minY, y - edge);
        maxY = Math.max(maxY, y + edge);
      }
      minX = Math.floor(minX);
      maxX = Math.ceil(maxX);
      minY = Math.floor(minY);
      maxY = Math.ceil(maxY);
      context.beginPath();
      context.rect(minX, minY, maxX - minX, maxY - minY);
      context.clip();
      context.clearRect(minX, minY, maxX - minX, maxY - minY);
      context.drawImage(background, left, top, width, height);
      for (let i = 0; i < points.length; i += PARTICLE_STRIDE) {
        const y = top + (1 - points[i + 1]) * height / 2;
        if (y < minY - padding) continue;
        if (y > maxY + padding) break;
        const subject = points[i + 7];
        if (!subject) continue;
        const x = left + (points[i] + 1) * width / 2;
        if (x < minX - padding || x > maxX + padding) continue;
        let pushX = 0;
        let pushY = 0;
        let opening = 0;
        for (let f = 0; f < fields.length; f += 4) {
          const strength = fields[f + 3] * subject;
          if (strength <= 0.002) continue;
          const dx = x - fields[f];
          const dy = y - fields[f + 1];
          const radius = fields[f + 2];
          const projection = (dx * axisX + dy * axisY) * 0.24 * flow[3];
          const shapedX = dx - axisX * projection;
          const shapedY = dy - axisY * projection;
          const distanceSquared = shapedX * shapedX + shapedY * shapedY;
          if (distanceSquared >= radius * radius) continue;
          const distance = Math.sqrt(distanceSquared);
          const r = distance / radius;
          const influence = (1 - smoothRange(r, 0.10, 1)) * strength;
          const radial = 0.30 + points[i + 6] * 0.12;
          const tangent = 0.09 * Math.sin(19 * r - flow[2] * 11 + points[i + 5] * 2);
          const drift = 0.16 + 0.16 * (1 + Math.sin(flow[2] * 7 + points[i + 5] * 14));
          const force = radius * influence / Math.max(1, distance);
          pushX += (dx * radial - dy * tangent - flow[0] * distance * 0.12) * force;
          pushY += (dy * radial + dx * tangent + distance * drift) * force;
          opening = Math.max(opening, (1 - smoothRange(r, 0.18, 0.71)) * strength);
        }
        const limit = Math.max(1, Math.hypot(pushX, pushY) / (fields[2] * 0.62));
        context.globalAlpha = progress * (1 - opening * 0.99);
        plot(context, colors[i / PARTICLE_STRIDE], x + pushX / limit, y + pushY / limit,
          box.step * scale * (0.34 + points[i + 6] * 0.12));
      }
      context.restore();
    }
  };
}

function createRenderer(canvas, preferWebgl = true) {
  if (!preferWebgl) return { canvas, renderer: canvasRenderer(canvas), mode: 'canvas' };
  try {
    return { canvas, renderer: webglRenderer(canvas), mode: 'webgl' };
  } catch {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    return { canvas: replacement, renderer: canvasRenderer(replacement), mode: 'canvas' };
  }
}

function samplePortrait(image, subject, mobile, fallback) {
  const density = fallback ? (mobile ? 265 : 380) : (mobile ? 385 : 560);
  const scale = density / Math.max(image.naturalWidth, image.naturalHeight);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const sample = document.createElement('canvas');
  sample.width = width;
  sample.height = height;
  const context = sample.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  context.clearRect(0, 0, width, height);
  context.drawImage(subject, 0, 0, width, height);
  const mask = context.getImageData(0, 0, width, height).data;
  const points = new Float32Array(width * height * PARTICLE_STRIDE);
  let count = 0;
  let seed = 31997;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const alpha = pixels[offset + 3] / 255;
      if (alpha < 0.12) continue;
      const r = pixels[offset] / 255;
      const g = pixels[offset + 1] / 255;
      const b = pixels[offset + 2] / 255;
      if (Math.max(r, g, b) * alpha < 0.025) continue;
      const rx = random();
      const ry = random();
      points.set([
        (x + 0.5 + (rx - 0.5) * 0.54) * 2 / width - 1,
        1 - (y + 0.5 + (ry - 0.5) * 0.54) * 2 / height,
        r * alpha, g * alpha, b * alpha, rx, ry, mask[offset + 3] / 255
      ], count);
      count += PARTICLE_STRIDE;
    }
  }
  return { points: points.subarray(0, count), width, height };
}
