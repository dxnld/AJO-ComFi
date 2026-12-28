import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_SEEN_KEY,
  hasSeenOnboarding,
  markOnboardingSeen,
} from './onboardingState';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('hasSeenOnboarding returns false before marking and true after marking', () => {
  const store = memoryStorage();
  assert.equal(hasSeenOnboarding(store), false);
  markOnboardingSeen(store);
  assert.equal(store.getItem(ONBOARDING_SEEN_KEY), '1');
  assert.equal(hasSeenOnboarding(store), true);
});

test('helpers safely handle null or throwing storage', () => {
  assert.equal(hasSeenOnboarding(null), false);
  markOnboardingSeen(null);

  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(hasSeenOnboarding(broken), false);
  markOnboardingSeen(broken);
});
