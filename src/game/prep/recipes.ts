export type DishType = 'classic_fuchka';

export type SpicePreference = 'mild' | 'medium' | 'spicy';

export type TokPreference = 'regular' | 'extra';

export interface FuchkaOrderSpec {
  readonly dish: DishType;
  readonly pieceCount: number;
  readonly spiceLevel: SpicePreference;
  readonly tokLevel: TokPreference;
  readonly includeOnion: boolean;
  readonly includeCilantro: boolean;
  readonly includeBhajaMasala?: boolean;
  readonly includeBlackSalt?: boolean;
}

export interface OrderTicketLine {
  readonly label: string;
  readonly value: string;
}

export function formatSpiceLabel(spice: SpicePreference): string {
  switch (spice) {
    case 'mild':
      return 'Mild (No chili)';
    case 'medium':
      return 'Medium (1× chili)';
    case 'spicy':
      return 'Spicy (2× chili)';
  }
}

export function formatTokLabel(tok: TokPreference): string {
  return tok === 'extra' ? 'Extra Tangy (2×)' : 'Regular (1×)';
}

export function getOrderTicketLines(spec: FuchkaOrderSpec): readonly OrderTicketLine[] {
  const lines: OrderTicketLine[] = [
    { label: 'Shells', value: `${spec.pieceCount} Crispy` },
    { label: 'Filling', value: 'Aloo & Chola' },
    { label: 'Onions', value: spec.includeOnion ? 'Yes' : 'None' },
    { label: 'Cilantro', value: spec.includeCilantro ? 'Yes' : 'None' },
    { label: 'Spice', value: formatSpiceLabel(spec.spiceLevel) },
    { label: 'Tok', value: formatTokLabel(spec.tokLevel) },
  ];
  if (spec.includeBhajaMasala) {
    lines.push({ label: 'Masala', value: 'Bhaja Masala' });
  }
  if (spec.includeBlackSalt) {
    lines.push({ label: 'Salt', value: 'Bit Lobon' });
  }
  return lines;
}
