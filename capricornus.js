/* User-approved Capricornus trace; direction anchored at Theta Capricorni
   (Hipparcos I/239 ICRS: RA 316.48658082°, declination -17.23271095°).
   Reference artwork geometry is preserved in the tangent plane, rather
   than treating the rescaled drawing as individual catalog coordinates. */
window.createCapricornus = function (svg, focal) {
  const stars = [
    [284.7, 601.6, 6.5],
    [338.2, 613.8, 4.3],
    [473.1, 610.9, 4.2],
    [595.8, 619.2, 4.5],
    [935.5, 545.4, 6.4],
    [959.7, 475.0, 4.0],
    [966.0, 474.5, 3.2],
    [367.3, 701.0, 3.7],
    [449.6, 788.3, 4.6],
    [594.0, 863.5, 3.7],
    [703.3, 920.7, 4.4],
    [743.5, 869.1, 4.4]
  ];
  const edges = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[1,7],[7,8],[8,9],[9,10],[10,11],[11,4]];
  const radians = Math.PI / 180, near = 0.015;
  const link = svg.querySelector("a");
  const ns = "http://www.w3.org/2000/svg";
  const make = (tag, cls) => {
    const el = document.createElementNS(ns, tag);
    if (cls) el.setAttribute("class", cls);
    link.appendChild(el);
    return el;
  };
  const ink = make("path", "capricornus-ink");
  const hit = make("path", "capricornus-hit");
  // On-axis width 150 CSS px at the site's nominal focal length of 900px.
  // The drifting chameleon's unrotated nominal width is ~125 CSS px.
  const drawingScale = 150 / (966 - 284.7);
  const planeScale = drawingScale / 900;
  const anchorPitch = -17.23271095 * radians;
  const anchorYaw = 43.51341918 * radians;
  const horizon = svg.querySelector(".capricornus-horizon");
  const horizonText = horizon.querySelector("text");
  const actionText = "Alt・Azを表示";
  let observer = null, timer = null, watcher = null, locating = false;
  let horizontal = null;
  function horizonAngles(latitude, longitude, now) {
    // USNO approximate sidereal time: UTC approximates UT1 here.
    // https://aa.usno.navy.mil/faq/GAST and https://aa.usno.navy.mil/faq/alt_az
    const days = now / 86400000 - 10957.5;
    const sidereal = ((18.697374558 + 24.06570982441908 * days) % 24) * 15;
    // First-order precession from J2000, enough for a 0.1° sky readout.
    const ra0 = (360 - anchorYaw / radians) * radians;
    const years = days / 365.25;
    const ra = ra0 + years * (46.124 + 20.043 * Math.sin(ra0) * Math.tan(anchorPitch)) * radians / 3600;
    const dec = anchorPitch + years * 20.043 * Math.cos(ra0) * radians / 3600;
    const hour = (sidereal + longitude) * radians - ra;
    const lat = latitude * radians;
    const east = -Math.cos(dec) * Math.sin(hour);
    const north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(hour);
    const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour);
    const alt = Math.atan2(up, Math.hypot(east, north)) / radians;
    const az = (Math.atan2(east, north) / radians + 360) % 360;
    return { alt, az };
  }
  function updateHorizon() {
    if (!observer || document.hidden) return;
    const { alt, az } = horizonAngles(observer.latitude, observer.longitude, Date.now());
    horizontal = { pitch: alt * radians, yaw: az * radians };
    render();
    const signedAlt = `${alt < 0 ? "−" : "+"}${Math.abs(alt).toFixed(1)}`;
    horizonText.textContent = `Alt ${signedAlt}° · Az ${((Math.round(az * 10) % 3600) / 10).toFixed(1)}°`;
  }
  function toggleHorizon() {
    if (locating) return;
    if (observer) {
      navigator.geolocation.clearWatch(watcher); watcher = null;
      observer = null; clearInterval(timer); timer = null;
      horizontal = null;
      render();
      horizon.setAttribute("aria-pressed", "false");
      horizonText.textContent = actionText;
      return;
    }
    if (!navigator.geolocation) { horizonText.textContent = "位置情報を使えません"; return; }
    locating = true;
    horizonText.textContent = "位置情報を取得中…";
    // Location never leaves this page, is not stored, and is only requested on activation.
    watcher = navigator.geolocation.watchPosition(({ coords }) => {
      locating = false;
      observer = { latitude: coords.latitude, longitude: coords.longitude };
      horizon.setAttribute("aria-pressed", "true");
      updateHorizon();
      if (timer === null) timer = setInterval(updateHorizon, 10000);
    }, (error) => {
      locating = false;
      if (observer && error.code !== 1) return;
      if (watcher !== null) navigator.geolocation.clearWatch(watcher);
      watcher = null; observer = null; horizontal = null;
      clearInterval(timer); timer = null;
      horizon.setAttribute("aria-pressed", "false");
      horizonText.textContent = error.code === 1 ? "位置情報が許可されていません" : "取得できません · 再試行";
      render();
    }, { timeout: 10000, maximumAge: 0 });
  }
  horizon.addEventListener("click", toggleHorizon);
  horizon.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) toggleHorizon(); }
  });
  document.addEventListener("visibilitychange", updateHorizon);

  const points = stars.map(([x, y, r]) => {
    const el = make("circle", "capricornus-dot");
    el.setAttribute("r", (r * drawingScale).toFixed(3));
    return [(x - 595.8) * planeScale, (y - 619.2) * planeScale, el];
  });

  let pitch = 0, yaw = 0, width = svg.clientWidth, height = svg.clientHeight;
  function render() {
    if (!width || !height) return;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    // In local-sky mode yaw 0 is north and yaw +90° east. Without
    // permission, keep the original fixed ICRS reference as a fallback.
    const p = horizontal ? horizontal.pitch : anchorPitch;
    const a = horizontal ? horizontal.yaw : anchorYaw;
    const pC = Math.cos(p), pS = Math.sin(p), yC = Math.cos(a), yS = Math.sin(a);
    const view = points.map(([u, v]) => {
      const y = pC * v - pS, z0 = -pS * v - pC;
      const x = yC * u - yS * z0, z = yS * u + yC * z0;
      const depth = -sy * x + cy * z;
      return [cy * x + sy * z, cp * y - sp * depth, -(sp * y + cp * depth)];
    });
    const project = ([x, y, z]) => [width / 2 + focal * x / z, height / 2 + focal * y / z];
    const clip = (a, b) => {
      if (a[2] >= near) return a;
      const t = (near - a[2]) / (b[2] - a[2]);
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), near];
    };
    let visible = false, d = "";
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    const bound = (x, y) => {
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    };
    for (const [i, j] of edges) {
      const a = view[i], b = view[j];
      if (a[2] < near && b[2] < near) continue;
      const [x1, y1] = project(clip(a, b)), [x2, y2] = project(clip(b, a));
      bound(x1, y1); bound(x2, y2);
      d += `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
      // Only put the link in keyboard navigation when some part of it is visible.
      if (Math.max(x1, x2) >= 0 && Math.min(x1, x2) <= width &&
          Math.max(y1, y2) >= 0 && Math.min(y1, y2) <= height) visible = true;
    }
    ink.setAttribute("d", d);
    hit.setAttribute("d", d);
    points.forEach((point, i) => {
      const el = point[2], v = view[i];
      if (v[2] < near) { el.setAttribute("visibility", "hidden"); return; }
      const [x, y] = project(v);
      el.removeAttribute("visibility");
      el.setAttribute("cx", x.toFixed(2));
      el.setAttribute("cy", y.toFixed(2));
      if (x >= 0 && x <= width && y >= 0 && y <= height) visible = true;
    });
    link.setAttribute("tabindex", visible ? "0" : "-1");
    horizon.setAttribute("visibility", visible ? "visible" : "hidden");
    horizon.setAttribute("tabindex", visible ? "0" : "-1");
    if (visible) {
      const margin = 12, gap = 20, textWidth = 169, textHeight = 14;
      const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
      let x, y;
      if (right + gap + textWidth <= width - margin) {
        x = right + gap; y = top + 10;
      } else if (left - gap - textWidth >= margin) {
        x = left - gap - textWidth; y = top + 10;
      } else {
        x = (clamp(left, margin, width - margin) + clamp(right, margin, width - margin) - textWidth) / 2;
        y = bottom + gap + textHeight <= height - margin ? bottom + gap + 10 : top - gap - textHeight;
      }
      x = clamp(x, margin, width - textWidth - margin);
      y = clamp(y, margin + 10, height - textHeight - margin);
      horizon.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    }
  }

  new ResizeObserver(() => {
    width = svg.clientWidth;
    height = svg.clientHeight;
    render();
  }).observe(svg);
  return function setView(p, y) {
    pitch = p * radians;
    yaw = y * radians;
    render();
  };
};
