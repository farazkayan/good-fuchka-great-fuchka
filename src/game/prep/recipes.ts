import type { FuchkaRecipeId } from './recipeCatalog';

export type DishType = 'classic_fuchka' | 'doi_fuchka';

export type SpicePreference = 'mild' | 'medium' | 'spicy';

export type TokPreference = 'regular' | 'extra';

export type DoiPreference = 'regular' | 'extra';

export type ChutneyPreference = 'regular' | 'extra';

export interface FuchkaOrderSpec {
  readonly dish: DishType;
  readonly recipeId?: FuchkaRecipeId;
  readonly pieceCount: number;
  readonly spiceLevel: SpicePreference;
  readonly tokLevel: TokPreference;
  readonly includeOnion: boolean;
  readonly includeCilantro: boolean;
  readonly includeBhajaMasala?: boolean;
  readonly includeBlackSalt?: boolean;
  readonly includeEgg?: boolean;
  readonly includeMustardOil?: boolean;
  readonly includeNagaChili?: boolean;
  readonly includeLime?: boolean;
  readonly includeMint?: boolean;
  readonly includeKhejurGur?: boolean;
  // Task 013: Doi Fuchka platter order parameters
  readonly doiLevel?: DoiPreference;
  readonly chutneyLevel?: ChutneyPreference;
  readonly includeSev?: boolean;
  readonly includeCucumber?: boolean;
}

export interface OrderTicketLine {
  readonly label: string;
  readonly value: string;
}

export function formatDishLabel(dish: DishType): string {
  return dish === 'doi_fuchka' ? 'Doi Fuchka' : 'Classic Fuchka';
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

export function formatDoiLabel(doi: DoiPreference): string {
  return doi === 'extra' ? 'Extra Doi (2×)' : 'Sweet Doi (1×)';
}

export function formatChutneyLabel(chutney: ChutneyPreference): string {
  return chutney === 'extra' ? 'Extra Chutney (2×)' : 'Tamarind (1×)';
}

export function getOrderTicketLines(spec: FuchkaOrderSpec): readonly OrderTicketLine[] {
  if (spec.dish === 'doi_fuchka') {
    const lines: OrderTicketLine[] = [
      { label: 'Shells', value: `${spec.pieceCount} Crispy` },
      { label: 'Filling', value: 'Aloo & Chola' },
      { label: 'Sweet Doi', value: formatDoiLabel(spec.doiLevel ?? 'regular') },
      { label: 'Chutney', value: formatChutneyLabel(spec.chutneyLevel ?? 'regular') },
      { label: 'Onions', value: spec.includeOnion ? 'Yes' : 'None' },
      { label: 'Cilantro', value: spec.includeCilantro ? 'Yes' : 'None' },
      { label: 'Spice', value: formatSpiceLabel(spec.spiceLevel) },
    ];
    if (spec.includeSev) {
      lines.push({ label: 'Topping', value: 'Crunchy Sev' });
    }
    if (spec.includeCucumber) {
      lines.push({ label: 'Fresh', value: 'Crisp Cucumber' });
    }
    if (spec.includeBhajaMasala) {
      lines.push({ label: 'Masala', value: 'Bhaja Masala' });
    }
    if (spec.includeBlackSalt) {
      lines.push({ label: 'Salt', value: 'Bit Lobon' });
    }
    return lines;
  }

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
  if (spec.includeEgg) {
    lines.push({ label: 'Egg', value: 'Grated Dim' });
  }
  if (spec.includeMustardOil) {
    lines.push({ label: 'Oil', value: 'Mustard Oil' });
  }
  if (spec.includeNagaChili) {
    lines.push({ label: 'Naga', value: 'Naga Chili' });
  }
  if (spec.includeLime) {
    lines.push({ label: 'Tok +', value: 'Fresh Lime' });
  }
  if (spec.includeMint) {
    lines.push({ label: 'Tok +', value: 'Fresh Mint' });
  }
  if (spec.includeKhejurGur) {
    lines.push({ label: 'Tok +', value: 'Khejur Gur' });
  }
  return lines;
}

