import Phaser from 'phaser';
import type { RestaurantState } from '../types';
import { RestaurantBackdrop } from './RestaurantBackdrop';
import { CustomerSprite } from './CustomerSprite';
import { DialogueBubble } from '../ui/DialogueBubble';

export interface CounterViewCallbacks {
  onPrimaryAction: () => void;
}

export class CounterView {
  private readonly customer: CustomerSprite;
  private readonly dialogueBubble: DialogueBubble;

  public constructor(
    scene: Phaser.Scene,
    initialState: RestaurantState,
    callbacks: CounterViewCallbacks,
  ) {
    new RestaurantBackdrop(scene, 0);

    // Position Tariq behind the y=605 hand-drawn wooden counter so his torso tucks cleanly behind it
    this.customer = new CustomerSprite(scene, 456, 650);

    this.dialogueBubble = new DialogueBubble(scene, {
      x: 866,
      y: 312,
      speakerName: initialState.activeOrder.customerName,
      dialogue: initialState.activeOrder.requestDialogue,
      buttonLabel: 'Take Order',
      onAction: callbacks.onPrimaryAction,
    });

    this.syncWithState(initialState);
  }

  public syncWithState(state: RestaurantState): void {
    const isAccepted = state.orderStatus === 'accepted';
    const isInteractive = !state.isTransitioning && state.activeView === 'counter';

    this.customer.setExpression(isAccepted ? 'happy' : 'neutral');

    this.dialogueBubble.updateContent({
      speakerMeta: isAccepted
        ? `${state.activeOrder.customerName}  ·  Order Accepted`
        : `${state.activeOrder.customerName}  ·  At the Counter`,
      dialogue: isAccepted
        ? state.activeOrder.waitingDialogue
        : state.activeOrder.requestDialogue,
      buttonLabel: isAccepted ? 'Return to Prep' : 'Take Order',
      enabled: isInteractive,
    });
  }
}
