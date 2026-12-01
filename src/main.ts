/**
 * Application Entrypoint.
 *
 * Wires together the Canvas Game, Minimal HUD, Accessible HTML Modal Overlays
 * (Project Detail & Controls Help), and the Classic Portfolio view toggle.
 */

import './ui/styles.css';
import { Game } from './game';
import { renderClassicPortfolio } from './ui/classicView';
import { HudController } from './ui/hud';
import { ModalManager } from './ui/modal';
import {
  buildControlsHelpElement,
  buildProjectPanelElement,
} from './ui/projectPanel';

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required DOM element #${id}`);
  }
  return el as T;
}

function bootstrap(): void {
  const gameShell = requireElement<HTMLElement>('game-shell');
  const canvas = requireElement<HTMLCanvasElement>('game-canvas');
  const classicRoot = requireElement<HTMLElement>('classic-root');
  const locationEl = requireElement<HTMLElement>('hud-location');
  const helpBtn = requireElement<HTMLButtonElement>('btn-help');
  const classicToggleBtn = requireElement<HTMLButtonElement>('btn-classic-toggle');
  const modalBackdrop = requireElement<HTMLElement>('modal-backdrop');
  const modalDialog = requireElement<HTMLElement>('modal-dialog');

  let isClassicMode = false;

  const syncPauseState = (): void => {
    game.setPaused(isClassicMode || modal.isOpen());
  };

  const modal = new ModalManager(modalBackdrop, modalDialog, () => {
    syncPauseState();
    if (!modal.isOpen() && !isClassicMode) {
      canvas.focus();
    }
  });

  const setClassicMode = (enabled: boolean): void => {
    isClassicMode = enabled;
    if (enabled) {
      modal.close();
      renderClassicPortfolio(classicRoot, () => setClassicMode(false));
      gameShell.hidden = true;
      classicRoot.hidden = false;
      window.scrollTo(0, 0);
    } else {
      classicRoot.hidden = true;
      gameShell.hidden = false;
      game.resizeCanvasInteger();
      canvas.focus();
    }
    syncPauseState();
  };

  const hud = new HudController(
    { locationEl, helpBtn, classicToggleBtn },
    {
      onOpenHelp: () => {
        modal.open(buildControlsHelpElement(() => modal.close()));
      },
      onOpenClassic: () => {
        setClassicMode(true);
      },
    },
  );

  const game = new Game(canvas, {
    onSceneChange: (sceneId) => {
      hud.setScene(sceneId);
    },
    onOpenProject: (project) => {
      modal.open(buildProjectPanelElement(project, () => modal.close()));
    },
  });

  // Allow clicking the canvas to focus it for immediate keyboard input
  canvas.addEventListener('click', () => canvas.focus());

  game.start();
  canvas.focus();
}

bootstrap();
