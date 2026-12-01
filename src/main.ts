/**
 * Application Entrypoint.
 *
 * Wires together the Canvas Game, Minimal HUD + Visited Tracker + Coins,
 * Reusable Accessible Panel Overlay (including Pet Shop & Farm shops),
 * and the Classic Portfolio view toggle.
 */

import './ui/styles.css';
import { CONTENT } from './content';
import { Game } from './game';
import { renderClassicPortfolio } from './ui/classicView';
import { HudController } from './ui/hud';
import { PanelManager } from './ui/panel';

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required DOM element #${id}`);
  }
  return el as T;
}

async function bootstrap(): Promise<void> {
  const gameShell = requireElement<HTMLElement>('game-shell');
  const canvas = requireElement<HTMLCanvasElement>('game-canvas');
  const classicRoot = requireElement<HTMLElement>('classic-root');
  const locationEl = requireElement<HTMLElement>('hud-location');
  const visitedEl = requireElement<HTMLElement>('hud-visited');
  const coinsEl = requireElement<HTMLElement>('hud-coins');
  const mountToggleBtn = requireElement<HTMLButtonElement>('btn-mount-toggle');
  const muteBtn = requireElement<HTMLButtonElement>('btn-mute');
  const helpBtn = requireElement<HTMLButtonElement>('btn-help');
  const classicToggleBtn = requireElement<HTMLButtonElement>('btn-classic-toggle');
  const contactToastEl = requireElement<HTMLElement>('hud-contact-toast');
  const toastContactBtn = requireElement<HTMLButtonElement>('btn-toast-contact');
  const toastDismissBtn = requireElement<HTMLButtonElement>('btn-toast-dismiss');
  const panelBackdrop = requireElement<HTMLElement>('panel-backdrop');
  const panelDialog = requireElement<HTMLElement>('panel-dialog');

  let isClassicMode = false;

  const game = new Game(canvas, {
    onSceneChange: (sceneId) => hud.setScene(sceneId),
    onOpenPanel: (request) => panel.open(request),
  });

  const syncPauseState = (): void => {
    game.setPaused(isClassicMode || panel.isOpen());
  };

  const panel = new PanelManager(
    panelBackdrop,
    panelDialog,
    game.getAssets(),
    game.getCompanions(),
    () => {
      syncPauseState();
      if (!panel.isOpen() && !isClassicMode) {
        canvas.focus();
      }
    },
  );

  const setClassicMode = (enabled: boolean): void => {
    isClassicMode = enabled;
    if (enabled) {
      panel.close();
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

  const contactSection =
    CONTENT.about.sections.find((s) => s.contentKind === 'contact') ??
    CONTENT.about.sections[0];

  const hud = new HudController(
    {
      locationEl,
      visitedEl,
      coinsEl,
      mountToggleBtn,
      muteBtn,
      helpBtn,
      classicToggleBtn,
      contactToastEl,
      toastContactBtn,
      toastDismissBtn,
    },
    game.getCompanions(),
    {
      onOpenHelp: () => panel.open({ kind: 'controls' }),
      onOpenClassic: () => setClassicMode(true),
      onOpenContact: () => {
        if (contactSection) {
          panel.open({ kind: 'about', section: contactSection });
        }
      },
    },
  );

  canvas.addEventListener('click', () => canvas.focus());

  await game.start();
  hud.bindIcons(game.getAssets());
  canvas.focus();
}

void bootstrap();
