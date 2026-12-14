import Phaser from 'phaser';
import {
  SCENE_FADE_DURATION_MS,
  SCENE_KEYS,
  VIEW_TRANSITION_DURATION_MS,
} from '../constants';
import {
  canAcceptOrder,
  canClarifyOrder,
  canOpenPrep,
  canReturnToCounter,
  createInitialRestaurantState,
  getCameraScrollXForView,
  transitionRestaurantState,
} from '../state/restaurantState';
import type { RestaurantAction, RestaurantState } from '../types';
import { CounterView } from '../views/CounterView';
import { PrepView } from '../views/PrepView';
import { configureLogicalCamera } from '../utils/camera';
import { syncDomGameState } from '../utils/domState';
import { uiSound } from '../utils/audio';

export class RestaurantScene extends Phaser.Scene {
  private state: RestaurantState = createInitialRestaurantState();
  private counterView?: CounterView;
  private prepView?: PrepView;

  public constructor() {
    super({ key: SCENE_KEYS.RESTAURANT });
  }

  public create(): void {
    this.state = createInitialRestaurantState();

    // Two adjacent logical 1280x720 panels: Counter (0..1280) and Prep (1280..2560)
    const camera = configureLogicalCamera(this);
    camera.setScroll(getCameraScrollXForView('counter'), 0);
    camera.fadeIn(SCENE_FADE_DURATION_MS, 255, 245, 232);

    this.counterView = new CounterView(this, this.state, {
      onPrimaryAction: () => this.handleCounterPrimaryAction(),
      onClarifyAction: () => this.handleCounterClarifyAction(),
    });

    this.prepView = new PrepView(this, this.state, {
      onReturnToCounter: () => this.handleReturnToCounter(),
    });

    this.syncViewsAndDom();
    this.bindKeyboardShortcuts();
  }

  private handleCounterClarifyAction(): void {
    if (!canClarifyOrder(this.state)) {
      return;
    }
    uiSound.playTap();
    this.dispatchAndAnimate({ type: 'CLARIFY_ORDER' });
  }

  private handleCounterPrimaryAction(): void {
    if (canAcceptOrder(this.state)) {
      uiSound.playOrderAccepted();
      this.dispatchAndAnimate({ type: 'ACCEPT_ORDER' });
      return;
    }

    if (canOpenPrep(this.state)) {
      uiSound.playTap();
      this.dispatchAndAnimate({ type: 'OPEN_PREP' });
    }
  }

  private handleReturnToCounter(): void {
    if (!canReturnToCounter(this.state)) {
      return;
    }
    uiSound.playViewReturn();
    this.dispatchAndAnimate({ type: 'RETURN_TO_COUNTER' });
  }

  private dispatchAndAnimate(action: RestaurantAction): void {
    const nextState = transitionRestaurantState(this.state, action);
    if (nextState === this.state) {
      return;
    }

    this.state = nextState;
    this.syncViewsAndDom();

    if (!this.state.isTransitioning) {
      return;
    }

    const targetScrollX = getCameraScrollXForView(this.state.targetView);
    const camera = this.cameras.main;

    // Brief beat on ACCEPT_ORDER so the player sees Clara's delighted smile before sliding to prep
    const slideDelayMs = action.type === 'ACCEPT_ORDER' ? 420 : 0;

    this.tweens.killTweensOf(camera);
    this.tweens.add({
      targets: camera,
      scrollX: targetScrollX,
      delay: slideDelayMs,
      duration: VIEW_TRANSITION_DURATION_MS,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        this.state = transitionRestaurantState(this.state, {
          type: 'COMPLETE_TRANSITION',
        });
        this.syncViewsAndDom();
      },
    });
  }

  private syncViewsAndDom(): void {
    this.counterView?.syncWithState(this.state);
    this.prepView?.syncWithState(this.state);

    syncDomGameState({
      state: 'playing',
      scene: 'restaurant',
      view: this.state.activeView,
      orderState: this.state.orderStatus,
      transitioning: this.state.isTransitioning,
    });
  }

  private bindKeyboardShortcuts(): void {
    const onConfirm = (): void => {
      if (this.state.activeView === 'counter') {
        this.handleCounterPrimaryAction();
      }
    };

    const onEscape = (): void => {
      if (this.state.activeView === 'prep') {
        this.handleReturnToCounter();
      }
    };

    this.input.keyboard?.on('keydown-ENTER', onConfirm);
    this.input.keyboard?.on('keydown-SPACE', onConfirm);
    this.input.keyboard?.on('keydown-ESC', onEscape);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ENTER', onConfirm);
      this.input.keyboard?.off('keydown-SPACE', onConfirm);
      this.input.keyboard?.off('keydown-ESC', onEscape);
    });
  }
}
