import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import { lock } from '../../src/fixtures/lock';

const newPath = (): string => path.join(mkdtempSync(path.join(tmpdir(), 'twenty-qa-')), 'lock');

test.describe('the lock between workers', () => {
  test('is held by one at a time, and passed on when released', async () => {
    const at = newPath();
    const order: string[] = [];

    const release = await lock(at);
    const second = lock(at).then((releaseSecond) => {
      order.push('second has it');
      return releaseSecond;
    });
    order.push('first still has it');
    release();
    (await second)();

    expect(order).toEqual(['first still has it', 'second has it']);
    expect(existsSync(at)).toBe(false);
  });

  test('is taken over when whoever held it is long gone', async () => {
    const at = newPath();
    await lock(at);

    // Nothing released it; with no patience at all it counts as left behind.
    const release = await lock(at, -1);

    expect(existsSync(at)).toBe(true);
    release();
    expect(existsSync(at)).toBe(false);
  });
});
