import type { Variant } from '../../src/schema/scenario-schema';

export const DEFAULT_SEED = 18760600;
export const COMMITTED_SEEDS = Object.freeze(
  Array.from({ length: 50 }, (_, index) => DEFAULT_SEED + index),
);

export interface SimulationSelection {
  seed: number;
  variantIds: string[];
}

type VariantExclusionSource = Pick<Variant, 'id' | 'excludesVariantIds'>;

export function baselineSimulationSelection(): SimulationSelection {
  return { seed: DEFAULT_SEED, variantIds: [] };
}

export function deriveExcludedVariantIds(
  variants: readonly VariantExclusionSource[],
  selectedVariantIds: readonly string[],
): Set<string> {
  const selected = new Set(selectedVariantIds);
  const excluded = new Set<string>();

  for (const candidate of variants) {
    if (selected.has(candidate.id)) continue;
    const excludedBySelected = variants.some((variant) =>
      selected.has(variant.id) && variant.excludesVariantIds.includes(candidate.id));
    const reflexivelyExcludesSelected = candidate.excludesVariantIds.some((id) => selected.has(id));
    if (excludedBySelected || reflexivelyExcludesSelected) excluded.add(candidate.id);
  }

  return excluded;
}

export function toggleVariantId(
  variants: readonly VariantExclusionSource[],
  selectedVariantIds: readonly string[],
  variantId: string,
  enabled: boolean,
): string[] {
  if (!enabled) return selectedVariantIds.filter((id) => id !== variantId);
  if (selectedVariantIds.includes(variantId) ||
    deriveExcludedVariantIds(variants, selectedVariantIds).has(variantId)) {
    return [...selectedVariantIds];
  }
  return [...selectedVariantIds, variantId];
}
