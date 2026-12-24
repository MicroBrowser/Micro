// Positions are pixels, velocities pixels per millisecond. Sample once per
// throw so the shell, page and desktop can replay the same bounded trajectory.
export function petFlight(start, velocity, bounds, scale = 1) {
  const {left, right, top, bottom} = bounds;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dt = 1000 / 60;
  let x = clamp(start.x, left, right);
  let y = clamp(start.y, top, bottom);
  let vx = clamp(velocity.x, -3.6 * scale, 3.6 * scale);
  let vy = clamp(velocity.y, -2.7 * scale, 2.7 * scale);
  const frames = [{x, y, angle:0, squash:1}];
  let angle = 0;
  let squash = 1;
  for (let i = 0; i < 150; i++) {
    vy += .004 * scale * dt;
    x += vx * dt;
    y += vy * dt;
    squash += (1 - squash) * .35;
    if (x < left || x > right) {
      x = clamp(x, left, right);
      vx *= -.55;
      squash = 1.08;
    }
    if (y < top) {
      y = top;
      vy *= -.45;
    }
    if (y >= bottom) {
      y = bottom;
      if (vy > .26 * scale) {
        squash = .84;
        vy *= -.39;
      } else {
        vy = 0;
        vx *= .86;
      }
    }
    vx *= .984;
    const pitch = Math.atan2(vy, Math.abs(vx) + .1 * scale) * 180 / Math.PI;
    const lean = Math.sign(vx) * clamp(22 + pitch * .54, -38, 68);
    angle += ((vy === 0 ? 0 : lean) - angle) * .32;
    frames.push({x, y, angle, squash});
    if (vy === 0 && Math.abs(vx) < .018 * scale && Math.abs(angle) < 1) break;
  }
  frames.push({x, y:bottom, angle:0, squash:1});
  return frames;
}
