/* User-approved Capricornus trace; direction anchored at Theta Capricorni
   (Hipparcos I/239 ICRS: RA 316.48658082°, declination -17.23271095°).
   The trace is projected from the representative point of the browser's
   time zone, using no location permissions, external calls or IP lookup.
   Its proportions remain those of the reference artwork. */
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
  const coordinates = svg.querySelector(".capricornus-local-coordinates");
  const zoneNote = svg.querySelector(".capricornus-timezone-note");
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
  const pC = Math.cos(anchorPitch), pS = Math.sin(anchorPitch);
  const yC = Math.cos(anchorYaw), yS = Math.sin(anchorYaw);
  const fixedPoints = stars.map(([x, y, r]) => {
    const el = make("circle", "capricornus-dot");
    el.setAttribute("r", (r * drawingScale).toFixed(3));
    // Inverse of the site's yaw/pitch camera transform. Theta stays
    // anchored at its celestial direction while the trace keeps its shape.
    const u = (x - 595.8) * planeScale, v = (y - 619.2) * planeScale;
    const h = pC * v - pS, z = -pS * v - pC;
    return [yC * u - yS * z, h, yS * u + yC * z, el];
  });

  let points = fixedPoints;
  let pitch = 0, yaw = 0, gyroBasis = null, width = svg.clientWidth, height = svg.clientHeight;
  function updateSky() {
    if (document.hidden) return;
    const zones = window.solarSkyTimeZones;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const location = zones && Object.hasOwn(zones, zone) ? zones[zone] : null;
    if (!location) {
      points = fixedPoints;
      coordinates.textContent = "";
      render();
      return;
    }

    // Approximate Greenwich sidereal time, with UTC as UT1:
    // https://aa.usno.navy.mil/faq/GAST and https://aa.usno.navy.mil/faq/alt_az
    const days = Date.now() / 86400000 - 10957.5;
    const years = days / 365.25;
    const [latitude, longitude] = location;
    const sidereal = (((18.697374558 + 24.06570982441908 * days) % 24) * 15 + longitude) * radians;
    const ra0 = 316.48658082 * radians;
    // First-order precession from the ICRS/J2000 axes.
    const ra = ra0 + years * (46.124 + 20.043 * Math.sin(ra0) * Math.tan(anchorPitch)) * radians / 3600;
    const dec = anchorPitch + years * 20.043 * Math.cos(ra0) * radians / 3600;
    const lat = latitude * radians, h = sidereal - ra;
    const sH = Math.sin(h), cH = Math.cos(h), sD = Math.sin(dec), cD = Math.cos(dec);
    const sL = Math.sin(lat), cL = Math.cos(lat);

    // The object's ray and the west/south tangents, in the page's axes:
    // x east, -y up and -z north. Orient the drawing with the local sky
    // while preserving its proportions and the Theta Capricorni anchor.
    const center = [-cD * sH, -(sL * sD + cL * cD * cH), sL * cD * cH - cL * sD];
    const alt = Math.atan2(-center[1], Math.hypot(center[0], center[2])) / radians;
    const az = (Math.atan2(center[0], -center[2]) / radians + 360) % 360;
    const roundedAlt = Math.round(alt * 10) / 10;
    const roundedAz = (Math.round(az * 10) % 3600) / 10;
    coordinates.textContent = `≈ Alt ${roundedAlt < 0 ? "−" : "+"}${Math.abs(roundedAlt).toFixed(1)}° · Az ${roundedAz.toFixed(1)}°`;

    const west = [-cH, cL * sH, -sL * sH];
    const south = [-sD * sH, sL * cD - cL * sD * cH, sL * sD * cH + cL * cD];
    points = fixedPoints.map((point, i) => {
      const [x, y] = stars[i];
      const u = (x - 595.8) * planeScale, v = (y - 619.2) * planeScale;
      return [...center.map((value, j) => value + u * west[j] + v * south[j]), point[3]];
    });
    render();
  }
  function render() {
    if (!width || !height) return;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const view = points.map(([x, y, z]) => {
      const m = gyroBasis;
      if (m) return [m[0]*x + m[1]*y + m[2]*z, m[3]*x + m[4]*y + m[5]*z, -(m[6]*x + m[7]*y + m[8]*z)];
      const depth = -sy * x + cy * z;
      return [cy * x + sy * z, cp * y - sp * depth, -(sp * y + cp * depth)];
    });
    const project = ([x, y, z]) => [width / 2 + focal * x / z, height / 2 + focal * y / z];
    const clip = (a, b) => {
      if (a[2] >= near) return a;
      const t = (near - a[2]) / (b[2] - a[2]);
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), near];
    };
    let visible = false, d = "", left = Infinity, right = -Infinity, bottom = -Infinity;
    for (const [i, j] of edges) {
      const a = view[i], b = view[j];
      if (a[2] < near && b[2] < near) continue;
      const [x1, y1] = project(clip(a, b)), [x2, y2] = project(clip(b, a));
      left = Math.min(left, x1, x2); right = Math.max(right, x1, x2);
      bottom = Math.max(bottom, y1, y2);
      d += `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
      // Only put the link in keyboard navigation when some part of it is visible.
      if (Math.max(x1, x2) >= 0 && Math.min(x1, x2) <= width &&
          Math.max(y1, y2) >= 0 && Math.min(y1, y2) <= height) visible = true;
    }
    ink.setAttribute("d", d);
    hit.setAttribute("d", d);
    points.forEach((point, i) => {
      const el = point[3], v = view[i];
      if (v[2] < near) { el.setAttribute("visibility", "hidden"); return; }
      const [x, y] = project(v);
      el.removeAttribute("visibility");
      el.setAttribute("cx", x.toFixed(2));
      el.setAttribute("cy", y.toFixed(2));
      if (x >= 0 && x <= width && y >= 0 && y <= height) visible = true;
    });
    link.setAttribute("tabindex", visible ? "0" : "-1");
    const y = bottom + 23, margin = 85;
    const show = Boolean(coordinates.textContent) && visible && y + 19 <= height && y >= 12 && width >= margin * 2;
    coordinates.setAttribute("visibility", show ? "visible" : "hidden");
    zoneNote.setAttribute("visibility", show ? "visible" : "hidden");
    if (show) {
      const x = Math.max(margin, Math.min((left + right) / 2, width - margin)).toFixed(2);
      coordinates.setAttribute("x", x);
      coordinates.setAttribute("y", y.toFixed(2));
      zoneNote.setAttribute("x", x);
      zoneNote.setAttribute("y", (y + 14).toFixed(2));
    }
  }

  new ResizeObserver(() => {
    width = svg.clientWidth;
    height = svg.clientHeight;
    render();
  }).observe(svg);
  updateSky();
  setInterval(updateSky, 5000);
  document.addEventListener("visibilitychange", updateSky);
  return function setView(p, y, basis) {
    gyroBasis = basis;
    pitch = p * radians;
    yaw = y * radians;
    render();
  };
};
