/* Billboard artwork is rendered directly in the same 360° space as the page.
   Angles are continuous, so crossing ±180° never clips a sprite. */
(() => {
  const DEG = Math.PI / 180;
  const SCALE = 0.29; // 3 × the previous 0.58 / 6 angular size.
  const SPEED = 1.25; // deg/s; the site's nominal idle yaw is 1 deg/s.
  const PERIOD = 360 / SPEED;
  const motion = [
  ["cube-head-rounded.webp",-177,5,22,4.0,0.25,-1,1,1.0],
  ["headphones-duo.webp",-112,20,25,3.0,1.0,-1,19,0.7468247248094835],
  ["headphones-girl.webp",-57,-14,21,4.7,2.35,-1,1,0.49316170555108607],
  ["review_02.webp",-15,10,12,7.8,0.55,1,31,0.8148148148148148],
  ["zenigeba.webp",24,17,24,3.7,3.65,1,19,0.6138528138528139],
  ["headphones-boy.webp",91,-10,18,5.0,4.85,-1,31,0.3175542406311637],
  ["active_05.webp",139,22,16,6.1,5.3,1,31,0.8685714285714285],
  ["blonde-pixel.png",7,73.62,20,5.8,2.34,-1,26,0.742690058],
  ["owl-ink.webp",-147,-66.17,21,5.5,1.51,1,15,0.603651987],
  ["elephant-ink.webp",56,65.15,13,6.2,4.22,-1,23,1.804075235],
  ["neko-ink.webp",-87,-67.97,12,6.0,5.42,1,18,2.060070671],
  ["chameleon-ink.webp",115,-65.22,7.2,5.6,0.58,1,10,3.813186813],
  ["red-hat-character.webp",-34,76.08,20,5.8,1.3,-1,17,0.6666666666666666]
  ];

  const state = ([, bearing, latitude, height, depth, phase, direction, inclination, aspect], seconds) => {
    const t = (seconds % PERIOD) * SPEED * DEG;
    const lo = bearing * DEG + direction * t + 0.45 * DEG * (
      9 * (Math.sin(t + phase) - Math.sin(phase)) +
      2.5 * (Math.sin(2 * t + 1.7 * phase) - Math.sin(1.7 * phase))
    );
    const la = 0.46 * latitude * DEG + Math.atan(Math.tan(inclination * DEG) * Math.sin(lo - phase * 0.77));
    const distance = depth * (1 + 0.11 * Math.sin(t + phase + 0.5) + 0.025 * Math.sin(2 * t + 2.1 * phase));
    const halfHeight = SCALE * depth * Math.tan(0.5 * height * DEG);
    const tilt = DEG * (5.5 * Math.sin(t + 1.6 * phase) + 2.4 * Math.sin(2 * t + phase));
    return { lo, la, distance, halfHeight, tilt, aspect };
  };

  window.createSolarPanorama = function (canvas, perspective) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
    const inactive = { setView() {}, setActive() {} };
    if (!gl) return inactive;

    function setup() {
      const shader = (type, source) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
        return sh;
      };
      const program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, `
        attribute vec4 aClip;
        attribute vec2 aUV;
        varying vec2 vUV;
        void main() {
          vUV = aUV;
          gl_Position = aClip;
        }`));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec2 vUV;
        uniform sampler2D uSprite;
        void main() {
          gl_FragColor = texture2D(uSprite, vUV);
        }`));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const clip = gl.getAttribLocation(program, "aClip");
      const uv = gl.getAttribLocation(program, "aUV");
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, 4 * 6 * 4, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(clip);
      gl.enableVertexAttribArray(uv);
      gl.vertexAttribPointer(clip, 4, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 24, 16);
      gl.uniform1i(gl.getUniformLocation(program, "uSprite"), 0);
      gl.clearColor(1, 1, 1, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }

    const sprites = motion.map(config => ({ config, image: new Image(), texture: null }));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const quad = new Float32Array(24);
    const corners = [[-1, 1], [-1, -1], [1, 1], [1, -1]];
    let active = false, frame = 0, since = null, elapsed = 0;
    let pitch = 0, yaw = 0, dirty = true, lastDraw = -Infinity;

    function schedule() {
      if (!frame && active && !document.hidden && !gl.isContextLost()) {
        frame = requestAnimationFrame(draw);
      }
    }
    function upload(sprite) {
      if (!sprite.image.naturalWidth || gl.isContextLost()) return;
      sprite.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, sprite.texture);
      const w = sprite.image.naturalWidth, h = sprite.image.naturalHeight;
      const mipmapped = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmapped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprite.image);
      if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D);
      dirty = true;
      schedule();
    }

    function draw(t) {
      frame = 0;
      if (!active || document.hidden || gl.isContextLost()) return;
      if (!dirty && t - lastDraw < 1000 / 30 - 2) {
        schedule();
        return;
      }
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height || !sprites.some(sprite => sprite.texture)) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2240 / Math.max(width, height));
      const bw = Math.max(1, Math.round(width * scale)), bh = Math.max(1, Math.round(height * scale));
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
      gl.viewport(0, 0, bw, bh);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const seconds = reduced.matches ? 0 : (elapsed + (since === null ? 0 : t - since)) / 1000;
      const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
      const sx = 2 * perspective / width, syScreen = -2 * perspective / height;
      const sorted = sprites.filter(sprite => sprite.texture)
        .map(sprite => ({ texture: sprite.texture, ...state(sprite.config, seconds) }))
        .sort((a, b) => b.distance - a.distance);

      // Match the CSS world's order: apply yaw and then pitch.
      for (const a of sorted) {
        const ca = Math.cos(a.lo), sa = Math.sin(a.lo), cl = Math.cos(a.la), sl = Math.sin(a.la);
        const cr = Math.cos(a.tilt), sr = Math.sin(a.tilt);
        for (let i = 0; i < 4; i++) {
          const [u, v] = corners[i];
          const horizontal = a.halfHeight * (u * a.aspect * cr - v * sr);
          const vertical = a.halfHeight * (u * a.aspect * sr + v * cr);
          const x = a.distance * cl * sa + horizontal * ca - vertical * sl * sa;
          const y = -a.distance * sl - vertical * cl;
          const z = -a.distance * cl * ca + horizontal * sa + vertical * sl * ca;
          const z1 = -sy * x + cy * z;
          const w = -(sp * y + cp * z1);
          const k = i * 6;
          quad[k] = sx * (cy * x + sy * z);
          quad[k + 1] = syScreen * (cp * y - sp * z1);
          quad[k + 2] = w - 0.02;
          quad[k + 3] = w;
          quad[k + 4] = (u + 1) / 2;
          quad[k + 5] = (1 - v) / 2;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, quad);
        gl.bindTexture(gl.TEXTURE_2D, a.texture);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      canvas.classList.add("is-ready");
      lastDraw = t;
      dirty = false;
      if (!reduced.matches) schedule();
    }

    function sync() {
      const now = performance.now();
      if (active && !document.hidden && !reduced.matches) {
        if (since === null) since = now;
      } else {
        if (since !== null) elapsed += now - since;
        since = null;
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
      }
      dirty = true;
      schedule();
    }

    try { setup(); } catch { return inactive; }
    for (const sprite of sprites) {
      sprite.image.onload = () => upload(sprite);
      sprite.image.src = "media/drift/" + sprite.config[0];
    }
    window.addEventListener("resize", () => { dirty = true; schedule(); });
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      canvas.classList.remove("is-ready");
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      try { setup(); } catch { return; }
      for (const sprite of sprites) {
        sprite.texture = null;
        upload(sprite);
      }
      sync();
    });

    return {
      setView(p, y) {
        pitch = p * DEG;
        yaw = (y % 360) * DEG;
        dirty = true;
        schedule();
      },
      setActive(value) {
        active = value;
        sync();
      }
    };
  };
})();
