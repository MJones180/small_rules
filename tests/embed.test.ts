import { expect, test } from 'vitest';
import { embedCode, embedded } from '../src/embed';

test('embed code is safe to paste whatever a dish is called', () => {
  const code = embedCode('https://example.com/lab/', 's=abc-_1', '"><script>alert(1)</script> & co', 680, 420);
  expect(code).not.toContain('<script');
  expect(code.match(/</g)).toHaveLength(2);
  expect(code).toContain('src="https://example.com/lab/?embed#s=abc-_1"');
  expect(code).toContain('aspect-ratio: 680 / 468');
  expect(code).not.toContain('min-height');
  expect(embedCode('https://example.com/', 's=a', 'Moon trip', 680, 420, true)).toContain('min-height: 430px');
  expect(embedded).toBe(false);
});
