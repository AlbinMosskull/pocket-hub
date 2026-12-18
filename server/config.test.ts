import { describe, expect, it } from 'vitest';
import { parseConfig } from './config';

describe('parseConfig', () => {
  it('splits and trims ALLOWED_USERS and applies safe defaults', () => {
    const c = parseConfig({ ALLOWED_USERS: ' a@x , b@x ,' });
    expect(c.ALLOWED_USERS).toEqual(['a@x', 'b@x']);
    expect(c.HOST).toBe('127.0.0.1');
    expect(c.PORT).toBe(8787);
  });

  it.each([undefined, '', ' , '])('rejects ALLOWED_USERS=%j', (v) => {
    expect(() => parseConfig({ ALLOWED_USERS: v })).toThrow(/ALLOWED_USERS/);
  });

  it('rejects a mistyped NODE_ENV', () => {
    expect(() => parseConfig({ ALLOWED_USERS: 'a@x', NODE_ENV: 'prod' })).toThrow(/NODE_ENV/);
  });
});
