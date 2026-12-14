import Phaser from 'phaser';
import type { RestaurantState } from '../types';
import { RestaurantBackdrop } from './RestaurantBackdrop';
import { CustomerSprite } from './CustomerSprite';
import { DialogueBubble } from '../ui/DialogueBubble';
import { RestaurantHud } from '../ui/RestaurantHud';

export interface CounterViewCallbacks {
  onPrimaryAction: () => void;
  onClarifyAction: () => void;
}

export class CounterView {
  private readonly hud: RestaurantHud;
  private readonly customer: CustomerSprite;
  private readonly dialogueBubble: DialogueBubble;

  public constructor(
    scene: Phaser.Scene,
    initialState: RestaurantState,
    callbacks: CounterViewCallbacks,
  ) {
    new RestaurantBackdrop(scene, 0);
    this.hud = new RestaurantHud(scene, initialState, 0);

    // Position Clara naturally on the left third, waist tucked cleanly behind the foreground counter slab
    this.customer = new CustomerSprite(scene, 272, 578);

    // Position the speech bubble cleanly to Clara's right with floating Okay / What? reply buttons
    this.dialogueBubble = new DialogueBubble(scene, {
      x: 842,
      y: 184,
      speakerName: initialState.activeOrder.customerName,
      dialogue: initialState.activeOrder.requestDialogue,
      primaryLabel: 'Okay',
      secondaryLabel: 'What?',
      onPrimaryAction: callbacks.onPrimaryAction,
      onSecondaryAction: callbacks.onClarifyAction,
    });

    this.syncWithState(initialState);
  }

  public syncWithState(state: RestaurantState): void {
    const isInteractive = !state.isTransitioning && state.activeView === 'counter';

    this.hud.syncWithState(state);

    if (state.dialogueStage === 'accepted') {
      this.customer.setExpression('happy');
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        dialogue: state.activeOrder.waitingDialogue,
        primaryLabel: 'To Kitchen',
        enabled: isInteractive,
      });
      return;
    }

    if (state.dialogueStage === 'clarified') {
      this.customer.setExpression('explaining');
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        dialogue: state.activeOrder.clarificationDialogue,
        primaryLabel: 'Got it!',
        enabled: isInteractive,
      });
      return;
    }

    this.customer.setExpression('neutral');
    this.dialogueBubble.updateContent({
      speakerName: state.activeOrder.customerName,
      dialogue: state.activeOrder.requestDialogue,
      primaryLabel: 'Okay',
      secondaryLabel: 'What?',
      enabled: isInteractive,
    });
  }
}
