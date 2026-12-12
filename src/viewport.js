// Limit high-DPI fill cost on folding screens without changing CSS coordinates.
export function renderRatio(width, height, dpr, touch) {
  const budget = touch ? 1250000 : 3500000;
  return Math.min(dpr || 1, 2, Math.sqrt(budget / Math.max(1, width * height)));
}

// Fit the diagonal of the home in the free area, leaving room for perspective
// at the near edge. Distance is measured along the build camera's view axis.
export function buildDistance(width, height, toolbarHeight, floorSize, fov) {
  const available = Math.max(1, Math.min(width, height - toolbarHeight));
  const span = floorSize * 1.22 + 0.6;
  return span * height / (2 * available * Math.tan(fov * Math.PI / 360)) + floorSize * 0.32;
}

// On desktop the build toolbar is at the top. On phones it is by the thumb.
export function buildInsets(height, rect) {
  return rect.top <= height - rect.bottom
    ? { top: rect.bottom, bottom: 0 }
    : { top: 0, bottom: height - rect.top };
}

// Perspective fit for the full cutaway. Project the eight bounding corners
// onto the camera basis to avoid clipping the front steps or back wall.
export function homeView(width, height, insets, size, extension, roof, fov) {
  const free = Math.max(height - insets, 90);
  const portrait = width < free * 0.96;
  const yaw = portrait ? 0.285 : 0.69;
  const pitch = portrait ? 0.87 : 0.62;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const h = Math.cos(pitch), v = Math.sin(pitch);
  const focal = 0.5 * height / Math.tan(fov * Math.PI / 360);
  const wide = size/2+0.2, deep = (size+extension)/2+0.13;
  const centre = roof * 0.38;
  let distance = 0;
  for (const x of [-wide,wide]) for (const z of [-deep,deep]) {
    const y = z < 0 || x < 0 ? roof-centre : -centre;
    const lateral = x*c-z*s, along = x*s+z*c;
    for (const level of [-centre, y]) {
      const depth = along*h+level*v;
      distance = Math.max(distance,depth + focal*2.07*Math.max(
        Math.abs(lateral)/width,Math.abs(level*h-along*v)/free));
    }
  }
  return { x:distance*h*s, y:distance*v, z:distance*h*c, centre };
}
