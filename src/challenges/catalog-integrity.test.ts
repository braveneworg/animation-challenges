import { describe, expect, it } from 'vitest';

import { TOTAL_PLANNED_CHALLENGES } from '@/challenges/categories';
import { checkCatalogIntegrity } from '@/challenges/integrity';
import { challengeRegistry } from '@/challenges/registry';

const { challenges, errors } = challengeRegistry;

/**
 * The catalog-wide rules themselves live in `integrity.ts` and are exercised against violating
 * fixtures in `integrity.test.ts`. What is left here is the part that needs the real registry: that
 * the modules on disk load and validate, that the rules find nothing wrong with them, and that the
 * catalog is complete, with every category and every series at exactly its planned size.
 */
describe('catalog integrity', () => {
  it('has no registry errors', () => {
    expect(errors).toEqual([]);
  });

  it('holds every planned challenge', () => {
    expect(challenges.length).toBe(TOTAL_PLANNED_CHALLENGES);
  });

  it('satisfies every catalog integrity rule, as a complete catalog', () => {
    expect(checkCatalogIntegrity(challenges, { isComplete: true })).toEqual([]);
  });

  it('would notice a missing challenge', () => {
    const [missing, ...others] = challenges;
    expect(checkCatalogIntegrity(others, { isComplete: true })).toContainEqual(
      expect.stringMatching(new RegExp(`^${missing?.categoryId ?? 'no category'}: `)),
    );
  });
});
