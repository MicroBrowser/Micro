import type { PetName } from "../browser/types";
import type { browserEdge, desktopBounds } from "../browser/desktopPet";

type Bounds = Awaited<ReturnType<typeof desktopBounds>>;
type Gait = {distance: number; seconds: number; path: (t: number) => [number, number]};
const arc = (t: number) => Math.sin(Math.PI * t);
const bounce = (t: number, count: number) => Math.abs(arc(t * count));
const ease = (t: number) => t * t * (3 - 2 * t);

// Each path returns forward progress and lift in logical pixels.
export const gaits: Record<PetName, Gait> = {
  Ronaldo: {distance: 224, seconds: 2.5, path: t => [ease(t), 4 * bounce(t, 10)]},
  Dash: {distance: 205, seconds: 2.8, path: t => [t - .024 * arc(10*t), 5 * bounce(t, 10)]},
  Rusty: {distance: 182, seconds: 3.2, path: t => [t, 3 * bounce(t, 8)]},
  Maple: {distance: 130, seconds: 4, path: t => [ease(t), 4 * bounce(t, 8)]},
  Mochi: {distance: 164, seconds: 3, path: t => [t, 35 * bounce(t, 4)]},
  Volt: {distance: 232, seconds: 2, path: t => [ease(t) + .07 * arc(4*t), 9 * bounce(t, 2)]},
  Orbit: {distance: 138, seconds: 5, path: t => [t + .13 * arc(4*t), 44 * arc(2*t)**2]},
  Bit: {distance: 144, seconds: 3, path: t => [Math.floor(t*18)/18, 8 * Math.round(3*bounce(t, 3))]},
  Pip: {distance: 96, seconds: 6, path: t => [ease(t), 58 * arc(t)]},
  Dot: {distance: 90, seconds: 4, path: t => [Math.floor(t*6)/6, 3 * bounce(t, 6)]},
  Mac: {distance: 160, seconds: 3, path: t => [ease(Math.min(1, t*1.35)) - .05 * arc(6*t), 0]},
  Fern: {distance: 84, seconds: 6, path: t => [t + .06 * arc(6*t), 8 * arc(t)]},
  Jelly: {distance: 118, seconds: 5, path: t => [ease(t), 38 * arc(t) + 19 * bounce(t, 3)**2]},
  Wisp: {distance: 210, seconds: 4, path: t => [t, 80 * arc(t) * (1 - .65 * arc(3*t)**2)]},
  Sunny: {distance: 192, seconds: 5, path: t => [ease(t), 64 * arc(t)**2]},
};

export function perch(bounds: Bounds, edge: Awaited<ReturnType<typeof browserEdge>>) {
  if (!edge) return bounds;
  const left = Math.max(bounds.left, edge.left);
  const right = Math.min(bounds.right, edge.right - bounds.width);
  const bottom = edge.top - bounds.height;
  if (bounds.x < left || bounds.x > right || bottom < bounds.top || bottom > bounds.bottom ||
      Math.abs(bounds.y - bottom) > 24 * bounds.scale) return bounds;
  return {...bounds, left, right, bottom, y:bottom};
}

export function trip(name: PetName, bounds: Bounds, direction: number) {
  const {x, y, scale, left, right, top, bottom} = bounds;
  const {distance, path} = gaits[name];
  const step = Math.min(distance * scale, (right-left)/2);
  if (x + step > right) direction = -1;
  else if (x - step < left) direction = 1;
  return (t: number) => {
    const [progress, lift] = path(t);
    return {
      x: Math.max(left, Math.min(right, x + direction * step * progress)),
      y: Math.max(top, Math.min(bottom, y - lift * scale)),
    };
  };
}

export type Point = {x:number; y:number};

export function landing(b: Bounds, edge: Awaited<ReturnType<typeof browserEdge>>) {
  const ledge = edge ? edge.top-b.height : -Infinity;
  if (edge && ledge>=b.top && ledge<=b.bottom &&
      b.x>=edge.left && b.x+b.width<=edge.right && b.y<=ledge+24*b.scale)
    return {x:b.x,y:ledge};
  return {x:Math.min(b.right,Math.max(b.left,b.x)),y:b.bottom};
}
