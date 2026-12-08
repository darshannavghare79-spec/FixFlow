import type { ComplaintPriority } from '@/types/database';

export interface PrioritySuggestion {
  suggestedPriority: ComplaintPriority;
  isSafetyFlagged: boolean;
  reason: string;
  matchedSignals: string[];
}

const SAFETY_CRITICAL_KEYWORDS = [
  'spark',
  'sparks',
  'smoke',
  'burning',
  'fire',
  'gas leak',
  'exposed wire',
  'live wire',
  'electric shock',
  'short circuit',
  'flood',
  'flooding',
  'ceiling collapse',
  'structural',
  'hazard',
  'unsafe',
];

const HIGH_DISRUPTION_KEYWORDS = [
  'no power',
  'outage',
  'not cooling',
  'leaking',
  'leak',
  'no hdmi',
  'not displaying',
  'broken lock',
  'cannot open',
  'lecture hall',
  'server',
  'elevator',
  'broken outlet',
];

const LOW_IMPACT_KEYWORDS = [
  'paint',
  'scratch',
  'scuff',
  'cosmetic',
  'squeak',
  'minor',
  'loose handle',
  'wobbly chair',
];

/**
 * Computes an explainable priority suggestion and safety review flag
 * per PRD Section 7. Administrators always retain final override authority.
 */
export function suggestPriorityAndSafety(input: {
  title: string;
  description?: string;
  category: string;
}): PrioritySuggestion {
  const combined = `${input.title} ${input.description ?? ''} ${input.category}`.toLowerCase();

  const safetyMatches = SAFETY_CRITICAL_KEYWORDS.filter((kw) => combined.includes(kw));
  const isSafetyCategory = input.category.toLowerCase().includes('safety');

  if (safetyMatches.length > 0 || isSafetyCategory) {
    const signals = isSafetyCategory ? ['Safety & Structural category', ...safetyMatches] : safetyMatches;
    return {
      suggestedPriority: 'Critical',
      isSafetyFlagged: true,
      reason: `Flagged for prompt human safety review (${signals.slice(0, 3).join(', ')}).`,
      matchedSignals: signals,
    };
  }

  const highMatches = HIGH_DISRUPTION_KEYWORDS.filter((kw) => combined.includes(kw));
  if (highMatches.length > 0) {
    return {
      suggestedPriority: 'High',
      isSafetyFlagged: false,
      reason: `Suggested High priority due to operational disruption (${highMatches.slice(0, 3).join(', ')}).`,
      matchedSignals: highMatches,
    };
  }

  const lowMatches = LOW_IMPACT_KEYWORDS.filter((kw) => combined.includes(kw));
  if (lowMatches.length > 0) {
    return {
      suggestedPriority: 'Low',
      isSafetyFlagged: false,
      reason: `Suggested Low priority for minor/cosmetic issue (${lowMatches.slice(0, 3).join(', ')}).`,
      matchedSignals: lowMatches,
    };
  }

  return {
    suggestedPriority: 'Medium',
    isSafetyFlagged: false,
    reason: 'Default Medium priority for standard maintenance disruption.',
    matchedSignals: [],
  };
}
