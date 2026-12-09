import { describe, expect, it } from 'vitest';
import * as domain from './index.ts';

describe('domain scaffold', () => {
  it('loads the domain module under Vitest', () => {
    expect(domain).toBeTypeOf('object');
  });
});
