/**
 * Title Scene — "SKANDHA / UI/UX Designer", "Press Enter to start",
 * and hint "WASD to move · E to interact".
 */

import { GAME, PALETTE, PLAYER } from '../constants';
import { Scene, SceneContext } from './scene';

export class TitleScene implements Scene {
  public readonly id = 'title' as const;
  private readonly ctx: SceneContext;
  private elapsed = 0;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  public onEnter(): void {
    this.elapsed = 0;
  }

  public onExit(): void {
    // Nothing to tear down
  }

  public getTransitionFocus(): { x: number; y: number } {
    return { x: GAME.WIDTH / 2, y: GAME.HEIGHT / 2 };
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.ctx.input.consumeConfirm()) {
      this.ctx.transitionTo('village', undefined, this.getTransitionFocus());
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Background (ink)
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    // Subtle framed card in the center
    const cardW = 248;
    const cardH = 128;
    const cardX = Math.round((GAME.WIDTH - cardW) / 2);
    const cardY = Math.round((GAME.HEIGHT - cardH) / 2);

    ctx.fillStyle = PALETTE.LAVENDER;
    ctx.fillRect(cardX - 2, cardY - 2, cardW + 4, cardH + 4);
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // Small sage ground strip + chibi preview sprite
    const groundW = 48;
    const groundX = Math.round((GAME.WIDTH - groundW) / 2);
    const groundY = cardY + 34;
    ctx.fillStyle = PALETTE.SAGE;
    ctx.fillRect(groundX, groundY, groundW, 6);
    ctx.fillStyle = PALETTE.SAND;
    ctx.fillRect(groundX + 8, groundY + 2, groundW - 16, 2);

    const idleBob = Math.sin(this.elapsed * 3) > 0.4 ? 1 : 0;
    const chibiX = Math.round((GAME.WIDTH - PLAYER.SPRITE_WIDTH) / 2);
    const chibiY = groundY - PLAYER.SPRITE_HEIGHT + 4 - idleBob;
    this.ctx.assets.draw(ctx, 'player.down.0', chibiX, chibiY);

    // Title: SKANDHA
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = PALETTE.WHITE;
    ctx.font = 'bold 16px monospace';
    ctx.fillText('SKANDHA', GAME.WIDTH / 2, cardY + 58);

    // Subtitle: UI/UX Designer
    ctx.fillStyle = PALETTE.LAVENDER;
    ctx.font = 'bold 8px monospace';
    ctx.fillText('UI/UX Designer', GAME.WIDTH / 2, cardY + 74);

    // Blinking "Press Enter to start"
    const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 4.2);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.SAND;
    ctx.font = 'bold 8px monospace';
    ctx.fillText('Press Enter to start', GAME.WIDTH / 2, cardY + 98);
    ctx.globalAlpha = 1;

    // Controls hint
    ctx.fillStyle = PALETTE.WHITE;
    ctx.font = '7px monospace';
    ctx.fillText('WASD to move · E to interact', GAME.WIDTH / 2, cardY + 116);

    ctx.restore();
  }
}
