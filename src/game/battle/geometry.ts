import { Wall } from './types';

export function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}
export function distToPoint(u: { x: number; y: number }, px: number, py: number) {
  return Math.sqrt((u.x - px) ** 2 + (u.y - py) ** 2);
}

export function generateWallUnits(team: 'player' | 'enemy', baseY: number): Wall[] {
  const units: Wall[] = [];
  for (let i = 0; i < 7; i++) units.push({ x: 0.22, y: baseY - 0.3 + i * 0.1, hp: 1, maxHp: 1, alive: true, team, type: 'wall' });
  for (let i = 0; i < 5; i++) units.push({ x: 0.22 + i * 0.14, y: baseY, hp: 1, maxHp: 1, alive: true, team, type: 'wall' });
  for (let i = 0; i < 7; i++) units.push({ x: 0.78, y: baseY - 0.3 + i * 0.1, hp: 1, maxHp: 1, alive: true, team, type: 'wall' });
  return units;
}
