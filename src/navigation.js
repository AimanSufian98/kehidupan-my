// Half-metre grid. Flood from the actor so clicks inside walls resolve to
// the closest reachable tile. Four-way steps never cut an obstacle corner.
export function route(start, end, rectangles) {
  const width = 97, height = 81, count = width * height;
  const index = (x, z) => (z + 36) * width + x + 48;
  const point = i => ({ x: (i % width - 48) / 2, z: (Math.floor(i / width) - 36) / 2 });
  const parent = new Int16Array(count).fill(-1);
  for (const [left, top, right, bottom] of rectangles) {
    for (let z = Math.max(-36, Math.ceil(top * 2)); z <= Math.min(44, bottom * 2); z++) {
      for (let x = Math.max(-48, Math.ceil(left * 2)); x <= Math.min(48, right * 2); x++) {
        parent[index(x, z)] = -2;
      }
    }
  }
  const queue = new Int16Array(count);
  const first = index(Math.round(start.x * 2), Math.round(start.z * 2));
  let best = first, score = Infinity, tail = 1;
  parent[first] = first;
  queue[0] = first;
  for (let head = 0; head < tail; head++) {
    const i = queue[head], p = point(i);
    const distance = (p.x - end.x) ** 2 + (p.z - end.z) ** 2;
    if (distance < score) {
      best = i;
      score = distance;
      if (score < 0.001) break;
    }
    for (const n of [i - width, i + width, i - 1, i + 1]) {
      if (parent[n] !== -1 || Math.abs(i % width - n % width) > 1) continue;
      parent[n] = i;
      queue[tail++] = n;
    }
  }
  const path = [];
  let step = 0;
  for (let i = best; i !== first; i = parent[i]) {
    if (step !== i - parent[i]) path.push(point(i));
    step = i - parent[i];
  }
  return path.reverse();
}

export function advance(mesh, path, distance) {
  while (path.length && distance > 0) {
    const p = path[0];
    const dx = p.x - mesh.position.x, dz = p.z - mesh.position.z;
    const length = Math.hypot(dx, dz);
    mesh.rotation.y = Math.atan2(dx, dz);
    const fraction = length ? Math.min(1, distance / length) : 1;
    mesh.position.x += dx * fraction;
    mesh.position.z += dz * fraction;
    if (fraction === 1) path.shift();
    distance -= length;
  }
}

export function routine(npc, timeMinutes) {
  return npc.schedule.findLast(slot => timeMinutes >= slot.from) ?? npc.schedule.at(-1);
}
