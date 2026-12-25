/**
 * Application Entrypoint.
 *
 * Wires together the Canvas Game, Minimal HUD + Visited Tracker + Coins,
 * Reusable Accessible Panel Overlay (including Pet Shop & Farm shops),
 * and the Classic Portfolio view toggle.
 */

import './ui/styles.css';
import { HOUSE_ACCENTS, HouseSceneId, SceneId } from './constants';
import { CONTENT } from './content';
import { Game } from './game';
import { openUrlPip } from './ui/caseStudyPip';
import { DialogueBox } from './ui/dialogueBox';
import { HudController } from './ui/hud';
import { PanelManager } from './ui/panel';
import { TouchControls } from './ui/touchControls';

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
  const homeBtn = requireElement<HTMLButtonElement>('btn-home');
  const locationEl = requireElement<HTMLElement>('hud-location');
  const visitedEl = requireElement<HTMLElement>('hud-visited');
  const stagesEl = requireElement<HTMLElement>('hud-stages');
  const coinsEl = requireElement<HTMLElement>('hud-coins');
  const mountToggleBtn = requireElement<HTMLButtonElement>('btn-mount-toggle');
  const muteBtn = requireElement<HTMLButtonElement>('btn-mute');
  const helpBtn = requireElement<HTMLButtonElement>('btn-help');
  const contactBtn = requireElement<HTMLButtonElement>('btn-hud-contact');
  const classicToggleBtn = requireElement<HTMLButtonElement>('btn-classic-toggle');
  const contactToastEl = requireElement<HTMLElement>('hud-contact-toast');
  const toastContactBtn = requireElement<HTMLButtonElement>('btn-toast-contact');
  const toastDismissBtn = requireElement<HTMLButtonElement>('btn-toast-dismiss');
  const panelBackdrop = requireElement<HTMLElement>('panel-backdrop');
  const panelDialog = requireElement<HTMLElement>('panel-dialog');
  const dialogueOverlay = requireElement<HTMLElement>('dialogue-overlay');
  const touchControlsRoot = requireElement<HTMLElement>('touch-controls');
  const rotateHintEl = document.getElementById('rotate-hint');
  const titleActionsEl = document.getElementById('title-actions');
  const titlePlayBtn = document.getElementById('btn-title-play');
  const titleClassicBtn = document.getElementById('btn-title-classic');

  let isClassicMode = false;
  document.body.classList.add('is-playing');

  const openFramerPortfolioPip = (): void => {
    if (dialogue.isOpen()) dialogue.skip();
    panel.close();
    game.getAudio().playPanelOpen();
    openUrlPip({
      url: 'https://skandhaguhan.framer.website/',
      title: 'Skandha Guhan — Classic Portfolio',
      badge: 'PORTFOLIO',
    });
  };

  const INTRO_SEEN_KEY = 'skandha_portfolio_intro_seen';
  const houseGreetingKey = (houseId: string): string => `greeted_${houseId}`;
  let introSeenThisSession = false;
  const greetedHousesThisSession = new Set<string>();

  // Dev-only URL flag (?resetGreetings=1) clears intro + house greeting flags for first-visit testing
  let devBootScene: string | null = null;
  let isInitialSceneBoot = true;
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    devBootScene = params.get('scene');
    if (params.get('resetGreetings') === '1') {
      introSeenThisSession = false;
      greetedHousesThisSession.clear();
      try {
        window.localStorage.removeItem(INTRO_SEEN_KEY);
        for (const houseId of Object.keys(CONTENT.houseGreetings)) {
          window.localStorage.removeItem(houseGreetingKey(houseId));
        }
        const extraKeys: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith('greeted_')) {
            extraKeys.push(k);
          }
        }
        for (const k of extraKeys) {
          window.localStorage.removeItem(k);
        }
      } catch {
        // Storage unavailable
      }
      params.delete('resetGreetings');
      const query = params.toString();
      const cleanUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }

  const hasSeenIntro = (): boolean => {
    if (introSeenThisSession) return true;
    try {
      return window.localStorage.getItem(INTRO_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  };

  const markIntroSeen = (): void => {
    introSeenThisSession = true;
    try {
      window.localStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Storage unavailable (private mode/iframe); session flag still prevents re-opening
    }
  };

  const hasGreetedHouse = (houseId: string): boolean => {
    if (greetedHousesThisSession.has(houseId)) return true;
    try {
      return window.localStorage.getItem(houseGreetingKey(houseId)) === '1';
    } catch {
      return false;
    }
  };

  const markHouseGreeted = (houseId: string): void => {
    greetedHousesThisSession.add(houseId);
    try {
      window.localStorage.setItem(houseGreetingKey(houseId), '1');
    } catch {
      // Storage unavailable; session set still guarantees once-per-session
    }
  };

  let pendingGreetingRaf: number | null = null;
  let pendingGreetingTimer: number | null = null;

  const cancelPendingDialogueTrigger = (): void => {
    if (pendingGreetingRaf !== null) {
      window.cancelAnimationFrame(pendingGreetingRaf);
      pendingGreetingRaf = null;
    }
    if (pendingGreetingTimer !== null) {
      window.clearTimeout(pendingGreetingTimer);
      pendingGreetingTimer = null;
    }
  };

  const scheduleAfterIrisComplete = (
    expectedScene: SceneId,
    delayMs: number,
    callback: () => void,
  ): void => {
    cancelPendingDialogueTrigger();
    const waitUntilIrisIdle = (): void => {
      if (game.getCurrentSceneId() !== expectedScene) {
        pendingGreetingRaf = null;
        return;
      }
      if (game.isTransitioning()) {
        pendingGreetingRaf = window.requestAnimationFrame(waitUntilIrisIdle);
        return;
      }
      pendingGreetingRaf = null;
      pendingGreetingTimer = window.setTimeout(() => {
        pendingGreetingTimer = null;
        if (
          game.getCurrentSceneId() !== expectedScene ||
          game.isTransitioning() ||
          panel.isOpen() ||
          dialogue.isOpen() ||
          isClassicMode
        ) {
          return;
        }
        callback();
      }, delayMs);
    };
    pendingGreetingRaf = window.requestAnimationFrame(waitUntilIrisIdle);
  };

  const openIntroDialogue = (): void => {
    if (panel.isOpen() || dialogue.isOpen() || game.isTransitioning() || isClassicMode) {
      return;
    }
    markIntroSeen();
    dialogue.open({
      speaker: CONTENT.intro.speaker,
      lines: CONTENT.intro.lines,
      onComplete: () => {
        markIntroSeen();
      },
      onSkip: () => {
        markIntroSeen();
      },
    });
  };

  const openHouseGreeting = (houseId: HouseSceneId): void => {
    const greeting = CONTENT.houseGreetings[houseId];
    if (!greeting || greeting.lines.length === 0) return;
    if (panel.isOpen() || dialogue.isOpen() || game.isTransitioning() || isClassicMode) {
      return;
    }
    dialogue.open({
      speaker: CONTENT.intro.speaker,
      lines: greeting.lines,
      accentColor: HOUSE_ACCENTS[houseId],
      onComplete: () => {
        markHouseGreeted(houseId);
      },
      onSkip: () => {
        markHouseGreeted(houseId);
      },
    });
  };

  const game = new Game(canvas, {
    onSceneChange: (sceneId) => {
      cancelPendingDialogueTrigger();
      hud.setScene(sceneId);
      touchControls.setScene(sceneId);
      if (titleActionsEl) {
        titleActionsEl.hidden = sceneId !== 'title';
      }

      const isBootScene = isInitialSceneBoot;
      isInitialSceneBoot = false;

      if (sceneId === 'village' && !hasSeenIntro()) {
        scheduleAfterIrisComplete('village', 300, () => {
          if (!hasSeenIntro()) {
            openIntroDialogue();
          }
        });
        return;
      }

      const houseGreeting = CONTENT.houseGreetings[sceneId as HouseSceneId];
      if (houseGreeting && !hasGreetedHouse(sceneId)) {
        const allowBeforeIntro =
          import.meta.env.DEV && isBootScene && devBootScene === sceneId;
        if (hasSeenIntro() || allowBeforeIntro) {
          scheduleAfterIrisComplete(sceneId, 300, () => {
            if (!hasGreetedHouse(sceneId)) {
              openHouseGreeting(sceneId as HouseSceneId);
            }
          });
        }
      }
    },
    onOpenPanel: (request) => {
      cancelPendingDialogueTrigger();
      game.getAudio().playPanelOpen();
      panel.open(request);
    },
  });

  titlePlayBtn?.addEventListener('click', () => {
    game.startGameFromTitle();
    canvas.focus();
  });
  titleClassicBtn?.addEventListener('click', () => {
    openFramerPortfolioPip();
  });

  const touchControls = new TouchControls(
    touchControlsRoot,
    rotateHintEl,
    game.getInput(),
    game.getCompanions(),
    game.getAudio(),
  );

  let prevCoins = game.getCompanions().getCoins();
  game.getCompanions().onChange(() => {
    const nextCoins = game.getCompanions().getCoins();
    if (nextCoins < prevCoins) {
      game.getAudio().playPurchase();
    }
    prevCoins = nextCoins;
  });

  const syncPauseState = (): void => {
    const isPanelOpen = panel.isOpen();
    const isDialogueOpen = dialogue.isOpen();
    const paused = isClassicMode || isPanelOpen || isDialogueOpen;
    game.setPanelOpen(isPanelOpen);
    game.setDialogueOpen(isDialogueOpen);
    game.setPaused(paused);
    touchControls.setPaused(paused);
    game.getAudio().setPanelDuck(isPanelOpen || isDialogueOpen);
  };

  const dialogue = new DialogueBox(
    dialogueOverlay,
    game.getAudio(),
    (isOpen) => {
      syncPauseState();
      if (!isOpen && !isClassicMode && !panel.isOpen()) {
        canvas.focus();
      }
    },
  );

  const panel = new PanelManager(
    panelBackdrop,
    panelDialog,
    game.getAssets(),
    game.getCompanions(),
    game.getAudio(),
    () => {
      syncPauseState();
      if (!panel.isOpen()) {
        game.getAudio().playPanelClose();
        if (!isClassicMode) {
          canvas.focus();
        }
      }
    },
    {
      getVisitedHousesCount: () => hud.getVisitedHousesCount(),
      onGoToWork: () => {
        panel.close();
        game.goToHouse('work');
        canvas.focus();
      },
      onReplayIntro: () => {
        panel.close();
        window.setTimeout(() => {
          openIntroDialogue();
        }, 180);
      },
      canReplayGreeting: () => {
        const sceneId = game.getCurrentSceneId();
        const greeting = CONTENT.houseGreetings[sceneId as HouseSceneId];
        return Boolean(greeting && greeting.lines.length > 0);
      },
      onReplayGreeting: () => {
        const sceneId = game.getCurrentSceneId() as HouseSceneId;
        if (!CONTENT.houseGreetings[sceneId]) return;
        panel.close();
        window.setTimeout(() => {
          openHouseGreeting(sceneId);
        }, 180);
      },
    },
  );

  const setClassicMode = async (enabled: boolean): Promise<void> => {
    isClassicMode = enabled;
    document.body.classList.toggle('is-playing', !enabled);
    if (enabled) {
      panel.close();
      const { renderClassicPortfolio } = await import('./ui/classicView');
      renderClassicPortfolio(classicRoot, () => {
        void setClassicMode(false);
      });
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
    CONTENT.about.roomSections.find((s) => s.contentKind === 'contact') ??
    CONTENT.about.roomSections[0];

  const hud = new HudController(
    {
      homeBtn,
      locationEl,
      visitedEl,
      stagesEl,
      coinsEl,
      mountToggleBtn,
      muteBtn,
      helpBtn,
      contactBtn,
      classicToggleBtn,
      contactToastEl,
      toastContactBtn,
      toastDismissBtn,
    },
    game.getCompanions(),
    game.getAudio(),
    {
      onReturnHome: () => {
        cancelPendingDialogueTrigger();
        if (dialogue.isOpen()) dialogue.skip();
        panel.close();
        game.returnToTitle();
        canvas.focus();
      },
      onOpenHelp: () => {
        cancelPendingDialogueTrigger();
        if (dialogue.isOpen()) dialogue.skip();
        game.getAudio().playPanelOpen();
        panel.open({ kind: 'controls' });
      },
      onOpenClassic: () => {
        cancelPendingDialogueTrigger();
        openFramerPortfolioPip();
      },
      onOpenContact: () => {
        if (contactSection) {
          cancelPendingDialogueTrigger();
          if (dialogue.isOpen()) dialogue.skip();
          game.getAudio().playPanelOpen();
          panel.open({ kind: 'about', section: contactSection });
        }
      },
    },
  );

  canvas.addEventListener('click', () => canvas.focus());

  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingFill = document.getElementById('loading-bar-fill');
  const loadingPct = document.getElementById('loading-pct');
  const loadingBar = document.getElementById('loading-progressbar');

  await game.start((progress) => {
    const pct = Math.round(progress * 100);
    if (loadingFill) loadingFill.style.width = `${pct}%`;
    if (loadingPct) loadingPct.textContent = `${pct}%`;
    if (loadingBar) loadingBar.setAttribute('aria-valuenow', String(pct));
  });

  hud.bindIcons(game.getAssets());
  if (loadingOverlay) {
    loadingOverlay.hidden = true;
  }
  canvas.focus();
}

void bootstrap();
