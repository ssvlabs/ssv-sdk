import { describe, expect, it } from 'vitest';

// @ts-expect-error plain JavaScript module, run as-is by the release workflow
import { distTag } from './dist-tag.mjs';

describe('distTag', () => {
  it('sends a pre-release to the tag named by its identifier', () => {
    expect(distTag('2.0.0-hoodi.1', '1.1.1')).toBe('hoodi');
    expect(distTag('2.0.0-RC.0', '1.1.1')).toBe('rc');
  });

  it('never sends a pre-release to latest', () => {
    expect(() => distTag('2.0.0-latest.0', '1.1.1')).toThrow();
    expect(() => distTag('2.0.0-0', '1.1.1')).toThrow();
  });

  it('moves latest forward for a newer stable version', () => {
    expect(distTag('1.1.2', '1.1.1')).toBe('latest');
    expect(distTag('2.0.0', '1.1.9')).toBe('latest');
    expect(distTag('1.0.0', undefined)).toBe('latest');
  });

  it('keeps latest in place for a patch to an older line', () => {
    expect(distTag('1.1.2', '2.0.0')).toBe('release-1.x');
    expect(distTag('2.0.1', '2.1.0')).toBe('release-2.0.x');
  });

  it('refuses versions it cannot place', () => {
    expect(() => distTag('1.1.1', '1.1.1')).toThrow();
    expect(() => distTag('v1.1.2', '1.1.1')).toThrow();
    expect(() => distTag('1.1.2', '2.0.0-hoodi.0')).toThrow();
  });
});
