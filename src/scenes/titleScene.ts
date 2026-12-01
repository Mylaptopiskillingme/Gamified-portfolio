/**
 * Title Scene — "SKANDHA / UI/UX Designer", interactive 5-variant chibi hair
 * picker (keyboard A/D or ArrowLeft/Right, or click any sprite), crisp 1-bit
 * pixel bitmap typography, and "Press Enter to start".
 */

import { drawPixelText } from '../assets/pixelFont';
import {
  GAME,
  HAIR_VARIANTS,
  HairVariant,
  PALETTE,
  PLAYER,
} from '../constants';
import { Scene, SceneContext } from './scene';

const PICKER_Y = 74;
const PICKER_SLOT_STEP = 34;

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

  /** Handle direct canvas click to pick any of the 5 character variants or arrows. */
  public handleCanvasClick(logicalX: number, logicalY: number): void {
    const startX = this.getPickerStartX();
    // Check sprite row bounds (with generous vertical click area)
    if (logicalY >= PICKER_Y - 6 && logicalY <= PICKER_Y + 34) {
      for (let i = 0; i < HAIR_VARIANTS.length; i++) {
        const slotCenterX = startX + i * PICKER_SLOT_STEP;
        if (Math.abs(logicalX - slotCenterX) <= 14) {
          this.ctx.setHairVariant(HAIR_VARIANTS[i]);
          this.ctx.audio.playSelect();
          return;
        }
      }
    }

    // Check style label arrows row
    if (logicalY >= 106 && logicalY <= 122) {
      if (logicalX < GAME.WIDTH / 2 - 20) {
        this.cycleHair(-1);
      } else if (logicalX > GAME.WIDTH / 2 + 20) {
        this.cycleHair(1);
      }
      return;
    }

    // Tap/click on "PRESS ENTER TO START" area starts the game (great on touch!)
    if (logicalY >= 124 && logicalY <= 148) {
      this.ctx.audio.playInteract();
      this.ctx.transitionTo('village', undefined, this.getTransitionFocus());
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    if (this.ctx.input.consumeLeft()) {
      this.cycleHair(-1);
    } else if (this.ctx.input.consumeRight()) {
      this.cycleHair(1);
    }

    if (this.ctx.input.consumeConfirm()) {
      this.ctx.audio.playInteract();
      this.ctx.transitionTo('village', undefined, this.getTransitionFocus());
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // 1. Ink backdrop with crisp 2-tone pixel card border
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    const cardW = 264;
    const cardH = 148;
    const cardX = Math.round((GAME.WIDTH - cardW) / 2);
    const cardY = Math.round((GAME.HEIGHT - cardH) / 2) + 4;

    // Double pixel frame (Lavender outer + top-left white highlight + Deep Lavender bevel)
    ctx.fillStyle = PALETTE.LAVENDER;
    ctx.fillRect(cardX - 2, cardY - 2, cardW + 4, cardH + 4);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(cardX - 2, cardY - 2, cardW + 3, 1);
    ctx.fillRect(cardX - 2, cardY - 2, 1, cardH + 3);
    ctx.fillStyle = PALETTE.DEEP_LAVENDER;
    ctx.fillRect(cardX - 1, cardY - 1, cardW + 2, cardH + 2);
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(cardX, cardY, cardW, cardH);

    // Four crisp gold corner rivets inside the frame
    ctx.fillStyle = PALETTE.HAIR_YELLOW;
    ctx.fillRect(cardX + 3, cardY + 3, 2, 2);
    ctx.fillRect(cardX + cardW - 5, cardY + 3, 2, 2);
    ctx.fillRect(cardX + 3, cardY + cardH - 5, 2, 2);
    ctx.fillRect(cardX + cardW - 5, cardY + cardH - 5, 2, 2);

    // 2. Crisp Pixel Title Logo & Subtitle
    drawPixelText(ctx, 'SKANDHA', GAME.WIDTH / 2 + 1, cardY + 13, {
      color: PALETTE.INDIGO,
      scale: 2,
      spacing: 1,
      align: 'center',
    });
    drawPixelText(ctx, 'SKANDHA', GAME.WIDTH / 2, cardY + 12, {
      color: PALETTE.WHITE,
      shadowColor: PALETTE.DEEP_LAVENDER,
      scale: 2,
      spacing: 1,
      align: 'center',
    });

    // Three house-accent pixel gems flanking subtitle
    const gemY = cardY + 33;
    ctx.fillStyle = PALETTE.CORAL;
    ctx.fillRect(cardX + 66, gemY, 3, 3);
    ctx.fillStyle = PALETTE.INDIGO_LIGHT;
    ctx.fillRect(cardX + 71, gemY, 3, 3);
    ctx.fillStyle = PALETTE.MINT;
    ctx.fillRect(cardX + 76, gemY, 3, 3);

    ctx.fillStyle = PALETTE.MINT;
    ctx.fillRect(cardX + cardW - 79, gemY, 3, 3);
    ctx.fillStyle = PALETTE.INDIGO_LIGHT;
    ctx.fillRect(cardX + cardW - 74, gemY, 3, 3);
    ctx.fillStyle = PALETTE.CORAL;
    ctx.fillRect(cardX + cardW - 69, gemY, 3, 3);

    drawPixelText(ctx, 'UI/UX DESIGNER', GAME.WIDTH / 2, cardY + 31, {
      color: PALETTE.LAVENDER,
      scale: 1,
      spacing: 1,
      align: 'center',
    });

    // Subtle divider line with warm gold center pip
    ctx.fillStyle = PALETTE.DARK_STONE;
    ctx.fillRect(cardX + 32, cardY + 42, cardW - 64, 1);
    ctx.fillStyle = PALETTE.HAIR_YELLOW;
    ctx.fillRect(GAME.WIDTH / 2 - 2, cardY + 42, 4, 1);

    // 3. Sage & Sand Platform for the 5-variant Character Picker
    const platW = 186;
    const platX = Math.round((GAME.WIDTH - platW) / 2);
    const platY = PICKER_Y + 21;
    ctx.fillStyle = PALETTE.PINE_SHADOW;
    ctx.fillRect(platX, platY + 6, platW, 2);
    ctx.fillStyle = PALETTE.SAGE;
    ctx.fillRect(platX, platY, platW, 6);
    ctx.fillStyle = PALETTE.SAND;
    ctx.fillRect(platX + 6, platY + 2, platW - 12, 2);

    const selected = this.ctx.getHairVariant();
    const startX = this.getPickerStartX();
    const idleFrame = Math.floor(this.elapsed * PLAYER.IDLE_ANIM_FPS) % 2;
    const walkFrame = Math.floor(this.elapsed * PLAYER.WALK_ANIM_FPS) % 4;

    for (let i = 0; i < HAIR_VARIANTS.length; i++) {
      const variant: HairVariant = HAIR_VARIANTS[i];
      const isSelected = variant === selected;
      const cx = startX + i * PICKER_SLOT_STEP;
      const spriteX = Math.round(cx - PLAYER.SPRITE_WIDTH / 2);
      const spriteY = PICKER_Y;

      if (isSelected) {
        // Highlight pedestal marker behind selected chibi
        ctx.fillStyle = PALETTE.DEEP_LAVENDER;
        ctx.fillRect(spriteX - 2, spriteY - 2, PLAYER.SPRITE_WIDTH + 4, PLAYER.SPRITE_HEIGHT + 5);
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(spriteX - 1, spriteY - 1, PLAYER.SPRITE_WIDTH + 2, PLAYER.SPRITE_HEIGHT + 3);
        ctx.fillStyle = PALETTE.HAIR_YELLOW;
        ctx.fillRect(spriteX + 2, platY + 1, PLAYER.SPRITE_WIDTH - 4, 2);
      }

      // Shadow
      this.ctx.assets.draw(ctx, 'player.shadow', spriteX, spriteY + 17);

      // Selected variant plays lively 4-frame walk; others play 2-frame idle breathing
      const state = isSelected ? 'walk' : 'idle';
      const frame = isSelected ? walkFrame : idleFrame;
      this.ctx.assets.draw(ctx, `player.base.down.${state}.${frame}`, spriteX, spriteY);

      if (variant !== 'none') {
        this.ctx.assets.draw(
          ctx,
          `player.hair.${variant}.down.${state}.${frame}`,
          spriteX,
          spriteY,
        );
      }
    }

    // Selected style readout with crisp pixel arrows
    drawPixelText(
      ctx,
      `< STYLE: ${selected.toUpperCase()} >`,
      GAME.WIDTH / 2,
      cardY + 95,
      {
        color: PALETTE.MINT_LIGHT,
        scale: 1,
        spacing: 1,
        align: 'center',
        font: '4x5',
      },
    );

    // 4. Crisp 2-tone palette blink for "PRESS ENTER TO START" (zero alpha blur)
    const isBright = Math.floor(this.elapsed * 2.5) % 2 === 0;
    drawPixelText(ctx, 'PRESS ENTER TO START', GAME.WIDTH / 2, cardY + 112, {
      color: isBright ? PALETTE.HAIR_YELLOW : PALETTE.SAND,
      shadowColor: PALETTE.DEEP_TIMBER,
      scale: 1,
      spacing: 1,
      align: 'center',
    });

    // 5. Controls hint
    drawPixelText(
      ctx,
      'A/D PICKER · WASD MOVE · E INTERACT',
      GAME.WIDTH / 2,
      cardY + 130,
      {
        color: PALETTE.LIGHT_STONE,
        scale: 1,
        spacing: 1,
        align: 'center',
        font: '4x5',
      },
    );
  }

  private getPickerStartX(): number {
    const totalSpan = (HAIR_VARIANTS.length - 1) * PICKER_SLOT_STEP;
    return Math.round((GAME.WIDTH - totalSpan) / 2);
  }

  private cycleHair(delta: -1 | 1): void {
    const current = this.ctx.getHairVariant();
    const idx = HAIR_VARIANTS.indexOf(current);
    const nextIdx = (idx + delta + HAIR_VARIANTS.length) % HAIR_VARIANTS.length;
    this.ctx.setHairVariant(HAIR_VARIANTS[nextIdx]);
    this.ctx.audio.playSelect();
  }
}
