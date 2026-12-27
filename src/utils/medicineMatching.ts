import type { Medicine } from '../lib/supabase';

export type MatchResult = {
  medicine: Medicine;
  matchType: 'exact' | 'alias' | 'partial' | 'composition';
  matchedOn: string;
};

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Match a user query against the medicine catalogue.
 * Priority: exact name > brand alias > word-prefix partial > composition keyword.
 * This mirrors the original MediAssist matching chain (Dolo -> Paracetamol etc.)
 */
export function matchMedicines(query: string, catalogue: Medicine[]): MatchResult[] {
  const q = normalize(query);
  if (!q) return [];
  const results: MatchResult[] = [];

  for (const medicine of catalogue) {
    const name = normalize(medicine.name);
    if (name === q) {
      results.push({ medicine, matchType: 'exact', matchedOn: medicine.name });
      continue;
    }
    const aliasHit = (medicine.aliases ?? []).find((a) => normalize(a) === q);
    if (aliasHit) {
      results.push({ medicine, matchType: 'alias', matchedOn: `${aliasHit} is a brand name for ${medicine.name}` });
      continue;
    }
    if (name.startsWith(q) || name.split(' ').some((w) => w.startsWith(q))) {
      results.push({ medicine, matchType: 'partial', matchedOn: medicine.name });
      continue;
    }
    const comp = normalize(medicine.composition);
    if (comp && (comp.includes(q) || q.split(' ').some((w) => w.length > 3 && comp.includes(w)))) {
      results.push({ medicine, matchType: 'composition', matchedOn: medicine.composition });
    }
  }

  const rank = { exact: 0, alias: 1, partial: 2, composition: 3 };
  return results.sort((a, b) => rank[a.matchType] - rank[b.matchType] || a.medicine.name.localeCompare(b.medicine.name));
}

/**
 * Find alternatives: same active composition as the given medicine, excluding itself.
 */
export function findCompositionAlternatives(medicine: Medicine, catalogue: Medicine[]): Medicine[] {
  const comp = normalize(medicine.composition);
  if (!comp) return [];
  return catalogue.filter(
    (m) => m.id !== medicine.id && normalize(m.composition) === comp
  );
}

/**
 * Resolve a query to the single best medicine, or null if nothing matched.
 */
export function resolveBestMatch(query: string, catalogue: Medicine[]): MatchResult | null {
  const matches = matchMedicines(query, catalogue);
  return matches.length > 0 ? matches[0] : null;
}

export function detectDosage(text: string): string[] {
  const dosagePattern = /\b\d+\s?(mg|ml|mcg|g|iu)\b/gi;
  return Array.from(new Set(text.match(dosagePattern) ?? []));
}
