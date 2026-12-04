/* Full-sphere background, projected with the same camera as the CSS world. */
window.createSolarPanorama = function (canvas, perspective) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  const noop = { setView() {}, setActive() {} };
  if (!gl) return noop;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  try {
    gl.attachShader(program, compile(gl.VERTEX_SHADER, `
      attribute vec2 aPosition;
      varying vec2 vPosition;
      void main() {
        vPosition = aPosition;
        gl_Position = vec4(aPosition, 0.0, 1.0);
      }`));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying vec2 vPosition;
      uniform vec2 uViewport;
      uniform vec2 uPitch;
      uniform vec2 uYaw;
      uniform sampler2D uPanorama;
      const float PI = 3.14159265359;
      const float EDGE = 0.5 / 2560.0;
      void main() {
        vec3 r = normalize(vec3(vPosition * uViewport * vec2(1.0, -1.0), -1.0));
        // Inverse of the world's rotateX(pitch) rotateY(yaw).
        r = vec3(r.x, uPitch.x * r.y + uPitch.y * r.z, -uPitch.y * r.y + uPitch.x * r.z);
        r = vec3(uYaw.x * r.x - uYaw.y * r.z, r.y, uYaw.y * r.x + uYaw.x * r.z);
        float u = fract(atan(r.x, -r.z) / (2.0 * PI) + 0.5);
        float v = 0.5 + asin(clamp(r.y, -1.0, 1.0)) / PI;
        if (u < EDGE || u > 1.0 - EDGE) {
          // Filter across the two edges even on WebGL 1 NPOT textures.
          float offset = u < EDGE ? u : u - 1.0;
          gl_FragColor = mix(texture2D(uPanorama, vec2(1.0 - EDGE, v)),
                             texture2D(uPanorama, vec2(EDGE, v)), offset / (2.0 * EDGE) + 0.5);
        } else {
          gl_FragColor = texture2D(uPanorama, vec2(u, v));
        }
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  } catch {
    return noop;
  }

  gl.useProgram(program);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const viewport = gl.getUniformLocation(program, "uViewport");
  const pitchUniform = gl.getUniformLocation(program, "uPitch");
  const yawUniform = gl.getUniformLocation(program, "uYaw");
  gl.uniform1i(gl.getUniformLocation(program, "uPanorama"), 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const upload = source => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

  const video = document.createElement("video");
  video.className = "panorama-source";
  video.setAttribute("aria-hidden", "true");
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.preload = "none";
  canvas.after(video);
  video.src = "media/solar-drift-v2.mp4";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  let active = false, frame = 0, lastTime = -1, videoFrame = null;
  let videoDirty = true;
  const nativeVideoFrames = typeof video.requestVideoFrameCallback === "function";
  let ready = false, dirty = true, pitch = 0, yaw = 0;
  const poster = new Image();
  poster.onload = () => {
    if (!ready && !gl.isContextLost()) {
      upload(poster);
      ready = dirty = true;
      schedule();
    }
  };
  poster.src = "media/solar-drift-v2.jpg";

  function schedule() {
    if (active && !frame && !gl.isContextLost()) frame = requestAnimationFrame(draw);
  }
  // Only upload decoded frames, not a fresh copy of the HD texture on each display refresh.
  function watchVideo() {
    if (!nativeVideoFrames || videoFrame !== null || !active || video.paused
      || document.hidden || reduced.matches || gl.isContextLost()) return;
    videoFrame = video.requestVideoFrameCallback(() => {
      videoFrame = null;
      videoDirty = true;
      schedule();
      watchVideo();
    });
  }
  function stopWatchingVideo() {
    if (videoFrame !== null) video.cancelVideoFrameCallback(videoFrame);
    videoFrame = null;
  }
  function draw() {
    frame = 0;
    if (!active) return;
    if (!reduced.matches && video.readyState >= 2 && (videoDirty || (!nativeVideoFrames && lastTime !== video.currentTime))) {
      try {
        upload(video);
        lastTime = video.currentTime;
        videoDirty = false;
        ready = dirty = true;
      } catch {
        // Keep the poster if the device can't supply decoded video frames.
        video.pause();
      }
    }
    if (ready && dirty) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (w && h) {
        const scale = Math.min(window.devicePixelRatio || 1, 2240 / Math.max(w, h));
        const bw = Math.max(1, Math.round(w * scale)), bh = Math.max(1, Math.round(h * scale));
        if (canvas.width !== bw) canvas.width = bw;
        if (canvas.height !== bh) canvas.height = bh;
        gl.viewport(0, 0, bw, bh);
        gl.uniform2f(viewport, w / (2 * perspective), h / (2 * perspective));
        gl.uniform2f(pitchUniform, Math.cos(pitch), Math.sin(pitch));
        gl.uniform2f(yawUniform, Math.cos(yaw), Math.sin(yaw));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        canvas.classList.add("is-ready");
        dirty = false;
      }
    }
    if (!nativeVideoFrames && !video.paused && !reduced.matches) schedule();
  }
  function playback() {
    if (active && !document.hidden && !reduced.matches) {
      video.play().then(watchVideo).catch(schedule);
      schedule();
    } else {
      video.pause();
      stopWatchingVideo();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (active && !document.hidden && reduced.matches && poster.complete && poster.naturalWidth && !gl.isContextLost()) {
        upload(poster);
        lastTime = -1;
        videoDirty = true;
        ready = dirty = true;
        schedule();
      }
    }
  }
  const refreshFrame = () => { videoDirty = true; schedule(); };
  video.addEventListener("loadeddata", refreshFrame);
  video.addEventListener("seeked", refreshFrame);
  window.addEventListener("resize", () => { dirty = true; schedule(); });
  canvas.addEventListener("webglcontextlost", () => {
    canvas.classList.remove("is-ready");
    video.pause();
    stopWatchingVideo();
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  });
  document.addEventListener("visibilitychange", playback);
  reduced.addEventListener("change", playback);

  return {
    setView(p, y) {
      pitch = p * Math.PI / 180;
      yaw = (y % 360) * Math.PI / 180;
      dirty = true;
      schedule();
    },
    setActive(value) {
      active = value;
      playback();
    }
  };
};
