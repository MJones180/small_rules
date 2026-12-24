import { LIFE_H, LIFE_W, type LampGame, type LampLevel, type Spot } from '../sim/lamps';
import type { GamesLook } from '../store/look';
import type { Dish } from './dish';

const TAU = Math.PI * 2;

/** Draw a Lamplighter board. Shared by the puzzle and the level editor. `placed` are the player's own cells; leave it out once life is running. */
export function drawLamps(dish: Dish, look: GamesLook, level: LampLevel, g: LampGame, placed?: ReadonlySet<number>): void {
  const { ctx, canvas } = dish;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dish.scale, 0, 0, dish.scale, 0, 0);
  ctx.strokeStyle = look.others;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  for (let x = 1; x < LIFE_W; x++) [ctx.moveTo(x, 0), ctx.lineTo(x, LIFE_H)];
  for (let y = 1; y < LIFE_H; y++) [ctx.moveTo(0, y), ctx.lineTo(LIFE_W, y)];
  ctx.stroke();
  if (placed) {
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = look.you;
    ctx.fillRect(...(level.zone as [number, number, number, number]));
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = look.you;
    ctx.lineWidth = 0.08;
    ctx.setLineDash([0.4, 0.3]);
    ctx.strokeRect(...(level.zone as [number, number, number, number]));
    ctx.setLineDash([]);
  }
  g.cells.forEach((c, i) => {
    if (!c && !g.trail[i]) return;
    ctx.globalAlpha = c ? 1 : 0.13;
    ctx.fillStyle = c && placed && !placed.has(i) ? look.others : look.you;
    ctx.beginPath();
    ctx.roundRect((i % LIFE_W) + 0.07, Math.floor(i / LIFE_W) + 0.07, 0.86, 0.86, 0.18);
    ctx.fill();
  });
  const disc = ([x, y]: Spot, r: number) => {
    ctx.beginPath();
    ctx.arc(x + 0.5, y + 0.5, r, 0, TAU);
  };
  ctx.globalAlpha = 1;
  level.lamps.forEach((lamp, k) => {
    ctx.strokeStyle = ctx.fillStyle = look.goal;
    if (g.lit[k]) {
      ctx.globalAlpha = 0.25;
      disc(lamp, 1.3);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    disc(lamp, 0.38);
    ctx.lineWidth = 0.16;
    if (g.lit[k]) ctx.fill();
    else ctx.stroke();
  });
  ctx.strokeStyle = look.danger;
  ctx.lineWidth = 0.18;
  ctx.beginPath();
  for (const [x, y] of level.thorns) {
    ctx.moveTo(x + 0.2, y + 0.2);
    ctx.lineTo(x + 0.8, y + 0.8);
    ctx.moveTo(x + 0.8, y + 0.2);
    ctx.lineTo(x + 0.2, y + 0.8);
  }
  ctx.stroke();
}
