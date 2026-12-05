/* Earth-centered celestial directions: Hipparcos I/239 (ICRS), VizieR.
   Stick figure: Stellarium Western sky culture, Capricornus.
   https://cdsarc.cds.unistra.fr/viz-bin/cat/I/239
   https://github.com/Stellarium/stellarium-skycultures/blob/master/western/index.json */
window.createCapricornus = function (svg, focal) {
  const stars = [
    [304.51341030, -12.54485877, 3.58], // HIP 100064
    [305.25269347, -14.78140119, 3.05], // HIP 100345
    [316.48658082, -17.23271095, 4.08], // HIP 104139
    [320.56157261, -16.83455521, 4.28], // HIP 105515
    [325.02225935, -16.66225343, 3.69], // HIP 106985
    [326.75952199, -16.12656595, 2.85], // HIP 107556
    [321.66678212, -22.41137838, 3.77], // HIP 105881
    [311.52402547, -25.27051682, 4.13], // HIP 102485
    [312.95540084, -26.91912642, 4.12]  // HIP 102978
  ];
  const edges = [[0,1],[1,2],[2,3],[3,4],[4,5],[3,6],[6,2],[1,7],[2,8]];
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
  // The virtual observer is at the Earth's center. +Y on screen is down;
  // yaw zero is the equinox and east (increasing right ascension) is left.
  const points = stars.map(([ra, dec, mag]) => {
    const a = ra * radians, d = dec * radians;
    const el = make("circle", "capricornus-dot");
    el.setAttribute("r", (2.45 + (4.3 - mag) * 0.85).toFixed(2));
    return [-Math.sin(a) * Math.cos(d), -Math.sin(d), -Math.cos(a) * Math.cos(d), el];
  });

  let pitch = 0, yaw = 0, width = svg.clientWidth, height = svg.clientHeight;
  function render() {
    if (!width || !height) return;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const view = points.map(([x, y, z]) => {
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
    for (const [i, j] of edges) {
      const a = view[i], b = view[j];
      if (a[2] < near && b[2] < near) continue;
      const [x1, y1] = project(clip(a, b)), [x2, y2] = project(clip(b, a));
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
