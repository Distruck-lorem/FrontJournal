import { dotRenderer } from "./dot-renderer";
import { matrixPointer } from "./matrix-pointer";

// Each scene owns one animation loop. All coordinates are CSS pixels.
export const defaultName = "Porsche 911 GT3 RS";
export const defaultEffects = {
  speed: 1,
  brightness: 1,
  pointerOn: true,
  transmission: 0.66,
  left: "#ffffff",
  right: "#ffffff",
};
export type Effects = typeof defaultEffects;

// Row weights are independent of time and screen size.
const rows = Array.from({ length: 43 }, (_, j) => {
  const z = j / 42;
  return {
    z,
    glow: 0.11 + 0.17 * Math.sin(Math.PI * z),
    weight: 0.2 + 0.85 * Math.sin(Math.PI * z) ** 0.45,
  };
});

export function mountMatrix(
  field: HTMLDivElement,
  name: string,
  image: string,
  initial: Effects,
  initialPause: boolean,
  initialDots: boolean,
  onFailure: () => void,
) {
  let dots = dotRenderer(fallback);
  const hero = new Image(),
    custom = Boolean(image) && image !== "/obsidian/gallery/911-graphite.webp",
    scenePhoto = image.startsWith("/obsidian/gallery/") &&
      !/\/(911-graphite|911-classic|hillside|platinum)\.webp$/.test(image);
  let { speed, brightness, pointerOn, transmission, left, right } = initial;
  let covered = false,
    paused = initialPause,
    dotMode = initialDots;
  const reduced = paused || dotMode;
  let w: number,
    h: number,
    dpr: number,
    cw: number,
    ch: number,
    x: number,
    y: number;
  let photo: HTMLCanvasElement,
    mirror: HTMLCanvasElement,
    word: HTMLCanvasElement,
    env: HTMLCanvasElement,
    glints: HTMLCanvasElement,
    car: HTMLCanvasElement;
  let stream: Float32Array,
    used = 0,
    columns = 0;
  let bounds: ReturnType<typeof getBounds>;
  const rowOffset = new Float32Array(rows.length);
  let particles: {
      x: number;
      y: number;
      light: number;
      noise: number;
      size: number;
    }[] = [],
    ready = false,
    disposed = false;
  function fallback() {
    if (disposed) return;
    dots.destroy();
    dots = dotRenderer(fallback, true);
    setup(true);
  }
  function point(px: number, py: number, radius: number, opacity: number) {
    stream[used++] = px;
    stream[used++] = py;
    stream[used++] = radius;
    stream[used++] = opacity;
  }
  let elapsed = reduced ? 4 : 0,
    phase = 0,
    progress = +dotMode,
    blend = progress,
    last = 0,
    ticket = 0;
  const cursor = matrixPointer();
  const clamp = (t: number) => Math.min(1, Math.max(0, t)),
    smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    tau = 2 * Math.PI;
  function bitmap(a: number, b: number) {
    const s = document.createElement("canvas");
    s.width = Math.max(1, Math.round(a));
    s.height = Math.max(1, Math.round(b));
    return s;
  }
  function getBounds(img: HTMLImageElement): [number, number, number, number] {
    const scale = Math.min(1, 1024 / img.width, 800 / img.height),
      s = bitmap(img.width * scale, img.height * scale),
      c = s.getContext("2d")!;
    c.drawImage(img, 0, 0, s.width, s.height);
    const data = c.getImageData(0, 0, s.width, s.height).data;
    let l = s.width,
      t = s.height,
      r = 0,
      b = 0;
    for (let j = 0; j < s.height; j++)
      for (let i = 0; i < s.width; i++) {
        if (data[(j * s.width + i) * 4 + 3] > 56) {
          l = Math.min(l, i);
          r = Math.max(r, i);
          t = Math.min(t, j);
          b = Math.max(b, j);
        }
      }
    if (r <= l || b <= t) return [0, 0, img.width, img.height];
    return [l / scale, t / scale, (r - l + 1) / scale, (b - t + 1) / scale];
  }
  function setup(force = false) {
    if (!ready) return;
    const width = field.clientWidth,
      height = field.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(2, devicePixelRatio, 2880 / width);
    // ResizeObserver also reports the initial dimensions after setup.
    if (!force && w === width && h === height && dpr === scale) return;
    w = width;
    h = height;
    dpr = scale;
    // Budget only the animated pixels. The static car and title stay sharp.
    const budget = dots.accelerated ? 2_200_000 : 1_200_000;
    const dotScale = Math.min(dpr, Math.sqrt(budget / (w * h)));
    dots.canvas.width = Math.round(w * dotScale);
    dots.canvas.height = Math.round(h * dotScale);
    columns = Math.min(
      dots.accelerated ? 235 : 174,
      Math.ceil(w / (w < 670 ? 4.2 : 6.6)),
    );
    const ratio = bounds[2] / bounds[3],
      compact = w / h < 1.8;
    cw = Math.min(
      w * (w < 670 ? 0.94 : compact ? 0.86 : 0.765),
      h * ratio * (scenePhoto ? 0.68 : custom ? 0.59 : 0.64),
      1650,
    );
    ch = cw / ratio;
    x = (w - cw) / 2;
    y = h * 0.54 - ch * 0.48;
    if (!compact) y = h * 0.852 - ch;
    else y = Math.min(h * 0.83 - ch, h * 0.54 - ch * 0.42);
    photo = bitmap(cw * dpr, ch * dpr);
    const p = photo.getContext("2d")!;
    p.filter = scenePhoto ? "grayscale(100%) contrast(112%)" : "grayscale(100%)";
    p.imageSmoothingQuality = "high";
    p.drawImage(hero, ...bounds, 0, 0, photo.width, photo.height);
    // Fade rectangular photographs into the matrix once per resize, keeping
    // the center crisp. Transparent art keeps its natural silhouette.
    if (scenePhoto) {
      p.filter = "none";
      p.globalCompositeOperation = "destination-in";
      for (const fade of [
        p.createLinearGradient(0, 0, photo.width, 0),
        p.createLinearGradient(0, 0, 0, photo.height),
      ]) {
        fade.addColorStop(0, "transparent");
        fade.addColorStop(0.13, "#fff");
        fade.addColorStop(0.87, "#fff");
        fade.addColorStop(1, "transparent");
        p.fillStyle = fade;
        p.fillRect(0, 0, photo.width, photo.height);
      }
      p.globalCompositeOperation = "source-over";
    }
    // Cache highlights on the glass so reflections stay sharp over the moving dots.
    glints = bitmap(photo.width, photo.height);
    const gc = glints.getContext("2d")!,
      layer = p.getImageData(0, 0, photo.width, photo.height),
      rgba = layer.data,
      stride = 4 * photo.width;
    for (let k = 0; k < rgba.length; k += 4) {
      if (!rgba[k + 3]) continue;
      const light = rgba[k] / 255,
        edge = Math.max(
          Math.abs(rgba[k] - (rgba[k - 4] || 0)),
          Math.abs(rgba[k] - (rgba[k - stride] || 0)),
        );
      rgba[k + 3] *= clamp(
        light ** 4 * 0.93 + smooth(edge / 94) * light * 0.85,
      );
    }
    gc.putImageData(layer, 0, 0);
    mirror = bitmap(photo.width, Math.min(h * dpr * 0.16, photo.height));
    const m = mirror.getContext("2d")!;
    m.save();
    m.translate(0, photo.height);
    m.scale(1, -1);
    m.filter = "blur(" + dpr * 1.7 + "px)";
    m.drawImage(photo, 0, 0);
    m.restore();
    const mask = m.createLinearGradient(0, 0, 0, mirror.height);
    mask.addColorStop(0, "#ffffff65");
    mask.addColorStop(0.45, "#ffffff21");
    mask.addColorStop(1, "#ffffff00");
    m.fillStyle = mask;
    m.globalCompositeOperation = "destination-in";
    m.fillRect(0, 0, mirror.width, mirror.height);
    const step = Math.max(
        2.3,
        cw / (dots.accelerated ? 270 : 200),
        Math.sqrt((cw * ch) / 26000),
      ),
      s = bitmap(cw / step, ch / step),
      sc = s.getContext("2d")!;
    sc.drawImage(photo, 0, 0, s.width, s.height);
    const px = sc.getImageData(0, 0, s.width, s.height).data;
    particles = [];
    for (let j = 0; j < s.height; j++)
      for (let i = 0; i < s.width; i++) {
        const k = (j * s.width + i) * 4;
        if (px[k + 3] < 100) continue;
        const noise = Math.abs(Math.sin(k * 47.47) * 8392.123) % 1;
        const light = px[k] / 255;
        particles.push({
          x: (i + 0.5) / s.width,
          y: (j + 0.5) / s.height,
          light: 0.16 + 0.86 * light,
          noise,
          size: step * (0.16 + light * 0.23) * 1.8,
        });
      }
    stream = new Float32Array(
      ((columns + 5) * rows.length + particles.length) * 4,
    );
    dots.resize(w, h, stream.byteLength);
    dots.colors(left, right);
    word = bitmap(w * dpr, h * dpr);
    const a = word.getContext("2d")!;
    a.scale(dpr, dpr);
    const title = (
      custom || name !== defaultName ? name : "911 GT3 RS"
    ).toUpperCase();
    a.font = "810 140px FJWide, sans-serif";
    const metrics = a.measureText(title);
    const th = Math.min(h * 0.223, w * 0.159, (w * 118) / metrics.width),
      tw = Math.min(w * (compact ? 0.89 : 0.69), th * 8.45, 1560);
    const ty = Math.max(h * 0.075, y - th + ch * 0.105);
    a.save();
    a.translate((w - tw) / 2, ty + th);
    a.transform(
      tw / metrics.width,
      0,
      -0.18,
      th / metrics.actualBoundingBoxAscent,
      0,
      0,
    );
    a.fillStyle = "white";
    a.fillText(title, 0, 0);
    a.restore();
    a.globalCompositeOperation = "source-in";
    const grad = a.createLinearGradient(0, ty, 0, ty + th);
    grad.addColorStop(0, "#bdbdbd");
    grad.addColorStop(0.48, "#767676");
    grad.addColorStop(0.98, "#242424");
    a.fillStyle = grad;
    a.fillRect(0, 0, w, h);
    const tile = bitmap(
        Math.max(3, Math.min(w / 340, 5)) * dpr,
        Math.max(3, Math.min(w / 340, 5)) * dpr,
      ),
      t = tile.getContext("2d")!;
    t.fillStyle = "white";
    t.beginPath();
    t.arc(tile.width / 2, tile.height / 2, tile.width * 0.39, 0, tau);
    t.fill();
    a.setTransform(1, 0, 0, 1, 0, 0);
    a.globalCompositeOperation = "destination-in";
    a.fillStyle = a.createPattern(tile, "repeat")!;
    a.fillRect(0, 0, word.width, word.height);
    env = bitmap(w * dpr, h * dpr);
    const g = env.getContext("2d")!;
    g.scale(dpr, dpr);
    g.fillStyle = "#030303";
    g.fillRect(0, 0, w, h);
    function halo(
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      color: string,
    ) {
      g.save();
      g.translate(cx, cy);
      g.scale(rx, ry);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      f.addColorStop(0, color);
      f.addColorStop(1, "#0000");
      g.fillStyle = f;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
    halo(w * 0.5, y + ch * 0.56, w * 0.62, h * 0.58, "#4e4e4e");
    halo(w * 0.5, y + ch * 0.98, cw * 0.73, ch * 0.19, "#626262");
    halo(w * 0.5, y + ch, cw * 0.52, ch * 0.074, "#000");
    halo(w * 0.5, y + ch * 0.99, cw * 0.49, ch * 0.046, "#000");
    if (!custom)
      for (const f of [0.2, 0.807])
        halo(x + cw * f, y + ch, cw * 0.125, ch * 0.031, "#000");
    car = bitmap(photo.width, photo.height + mirror.height + dpr);
    car.style.left = (100 * x) / w + "%";
    car.style.top = (100 * y) / h + "%";
    car.style.width = (100 * cw) / w + "%";
    car.style.height = (100 * car.height) / (dpr * h) + "%";
    composeCar();
    previousDx = previousTitle = previousAlpha = NaN;
    field.replaceChildren(env, word, dots.canvas, car);
    field.setAttribute("aria-label", name + " dengan gelombang titik monokrom");
    draw();
  }
  // Merge the reflection, body and highlights only when the artwork or glass changes.
  function composeCar() {
    const c = car.getContext("2d")!;
    c.clearRect(0, 0, car.width, car.height);
    c.globalAlpha = 1 - transmission * 0.64;
    c.drawImage(mirror, 0, photo.height + dpr);
    c.globalAlpha = 1 - transmission;
    c.drawImage(photo, 0, 0);
    c.globalAlpha = 4 * transmission * (1 - transmission);
    c.drawImage(glints, 0, 0);
  }
  function waves() {
    const points = columns,
      ox = cursor.x * w,
      oy = cursor.y * h,
      reachSquared = Math.min(w * 0.33, 235) ** 2,
      freq = phase * 0.64;
    const base = y + ch * 0.54,
      amp = Math.min(ch * 0.47, 200),
      unit = Math.min(1.25, Math.max(0.76, w / 1340));
    for (let j = 0; j < rows.length; j++) {
      const z = rows[j].z;
      rowOffset[j] = (z - 0.5) * 1.47 + 0.13 * Math.cos(7 * z + freq);
    }
    for (let i = -2; i <= points + 2; i++) {
      const u = i / points,
        side = Math.abs(2 * u - 1),
        edge = (0.95 + 0.06 * side) * (1 - 0.78 * blend * (1 - side ** 3)),
        spread = 0.32 + 0.29 * side * side,
        radiusScale = unit * (0.83 + 0.2 * side);
      const f = u * 8.9 + freq * 0.62,
        shift = Math.sin(u * 10.5 - freq) * 0.18;
      for (let j = 0; j < rows.length; j++) {
        const { z, glow, weight } = rows[j],
          warp =
            Math.sin(f - z * 3.6) +
            0.39 * Math.cos(u * 16.8 + z * 4.3 - freq * 0.96);
        let px = w * u + unit * (z - 0.5) * 21 * Math.sin(f + z),
          py = base + amp * (warp * spread + rowOffset[j] + shift);
        let hot = 0;
        if (cursor.a > 0.001) {
          const dx = px - ox,
            dy = py - oy;
          const d2 = (dx * dx + dy * dy) / reachSquared;
          if (d2 < 1) {
            hot = (1 - d2) ** 2 * cursor.a;
            py += hot * Math.sin(12 * Math.sqrt(d2) - phase * 3) * 13;
            px += dx * hot * 0.2;
          }
        }
        const fade =
            smooth((py - y + ch * 0.15) / (ch * 0.52)) *
            smooth((y + ch - py) / (ch * 0.24)),
          crest = 0.5 + 0.5 * Math.cos(z * 9 - u * 6 + freq * 1.8);
        const value = (glow + 0.76 * crest * crest) * edge * fade * weight;
        const alpha = clamp((value + hot * 0.7) * brightness);
        if (alpha < 0.034) continue;
        const radius =
          radiusScale * (0.56 + z * 0.59 + crest * 0.35 + hot * 0.6);
        point(px, py, radius, alpha);
      }
    }
  }
  let previousDx = NaN,
    previousDy = NaN,
    previousTitle = -1,
    previousAlpha = -1;
  function draw() {
    if (!ready || !photo) return;
    const dx =
      Math.round(cursor.a * (cursor.x - 0.5) * Math.min(34, w * 0.032) * 100) /
      100;
    const dy =
      Math.round(cursor.a * (cursor.y - 0.5) * Math.min(10, h * 0.02) * 100) /
      100;
    const title = 0.96 * smooth(elapsed / 1.05);
    const alpha = smooth((elapsed - 1.35) / 1.22) * (1 - blend);
    if (dx !== previousDx || dy !== previousDy) {
      word.style.transform = `translate3d(${-dx * 0.55}px,${-dy * 0.55}px,0)`;
      car.style.transform = `translate3d(${dx}px,${dy}px,0)`;
      previousDx = dx;
      previousDy = dy;
    }
    if (title !== previousTitle)
      word.style.opacity = String((previousTitle = title));
    if (alpha !== previousAlpha)
      car.style.opacity = String((previousAlpha = alpha));
    used = 0;
    waves();
    const waveFloats = used;
    if (alpha < 0.999) {
      const settled = elapsed >= 1.77;
      for (const { x: a, y: b, light, noise: r, size } of particles) {
        const q = settled ? 1 : smooth((elapsed - 0.38 * a - 0.25 * r) / 1.14);
        const drift = 1 - q;
        const mx =
          a * cw +
          (drift
            ? drift * ((r - 0.5) * w * 0.64 + Math.sin(phase + r * 39) * 95)
            : 0);
        const my =
          b * ch +
          (drift
            ? drift *
              ((0.5 - b) * ch +
                Math.sin(10 * a + phase + r * 1.8) * 0.23 * h +
                (r - 0.5) * h * 0.37)
            : 0) +
          blend * 1.3 * Math.sin(phase * 2 + a * 15 + b * 4);
        const power = light * (0.89 + 0.11 * Math.sin(24 * a + phase * 2));
        point(
          x + dx + mx,
          y + dy + my,
          size * 0.55,
          clamp(power * (1 - alpha) * (0.12 + 0.88 * q) * 1.35),
        );
      }
    }
    dots.draw(stream, used, waveFloats);
  }
  field.onpointerenter =
    field.onpointermove =
    field.onpointerdown =
      (e) => {
        if (pointerOn && !paused && !covered)
          cursor.move(e.clientX, e.clientY, field.getBoundingClientRect());
      };
  field.onpointerleave = field.onpointercancel = cursor.reset;
  field.onpointerup = (e) => {
    if (e.pointerType === "touch") cursor.reset();
  };
  window.addEventListener("blur", cursor.reset);
  function frame(now: number) {
    ticket = 0;
    if (!ready || paused || covered || document.hidden) return;
    // Use whole refresh intervals: 60 → 60, 120 → 60, 144 → 72, 165 → 55, 180 → 60.
    ticket = requestAnimationFrame(frame);
    if (now - last < 13) return;
    const delta = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    elapsed += delta;
    phase += delta * speed;
    progress = clamp(progress + (dotMode ? 1 : -1) * delta * 1.7);
    blend = smooth(progress);
    cursor.advance(delta);
    draw();
  }
  function start() {
    if (!ticket && !paused && !covered && ready && !document.hidden) {
      last = performance.now();
      ticket = requestAnimationFrame(frame);
    }
  }

  function syncPlayback() {
    if (document.hidden || paused || covered) {
      cancelAnimationFrame(ticket);
      ticket = 0;
      cursor.reset();
    } else start();
  }
  document.addEventListener("visibilitychange", syncPlayback);
  // Stretch the existing frame during continuous resize, then rebuild once.
  let resizeTimer: number | undefined;
  const observer = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    const width = field.clientWidth,
      height = field.clientHeight;
    if (w === width && h === height) return;
    // Recompose immediately when focus mode or orientation changes.
    if (!w || !h || Math.abs(width / w - height / h) > 0.25) setup();
    else resizeTimer = window.setTimeout(setup, 90);
  });
  hero.src = image || "/obsidian/gallery/911-graphite.webp";
  Promise.all([
    hero.decode(),
    document.fonts.load("810 140px FJWide").catch(() => []),
  ])
    .then(() => {
      if (disposed) return;
      bounds = getBounds(hero);
      ready = true;
      setup();
      observer.observe(field);
      start();
    })
    .catch(() => {
      if (!disposed) onFailure();
    });
  return {
    update(next: Effects, stop: boolean, showDots: boolean) {
      const recolor = left !== next.left || right !== next.right;
      const glassChanged = transmission !== next.transmission;
      ({ speed, brightness, pointerOn, transmission, left, right } = next);
      if (!pointerOn) cursor.reset();
      if (stop && dotMode !== showDots) elapsed = Math.max(3, elapsed);
      dotMode = showDots;
      paused = stop;
      if (paused) {
        progress = blend = +dotMode;
        if (!pointerOn) cursor.a = 0;
      }
      if (ready && car && glassChanged) composeCar();
      if (ready && car && recolor) dots.colors(left, right);
      if (paused) draw();
      syncPlayback();
    },
    setCovered(value: boolean) {
      covered = value;
      syncPlayback();
    },
    replay() {
      elapsed = 0;
      paused = false;
      progress = blend = 0;
      dotMode = false;
      start();
    },
    destroy() {
      disposed = true;
      ready = false;
      observer.disconnect();
      window.clearTimeout(resizeTimer);
      cancelAnimationFrame(ticket);
      document.removeEventListener("visibilitychange", syncPlayback);
      window.removeEventListener("blur", cursor.reset);
      dots.destroy();
      field.replaceChildren();
      field.onpointerenter =
        field.onpointerdown =
        field.onpointermove =
        field.onpointerleave =
        field.onpointercancel =
        field.onpointerup =
          null;
    },
  };
}
