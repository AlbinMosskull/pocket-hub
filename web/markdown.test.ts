import { describe, expect, it } from 'vitest';
import { markdown } from './markdown';

describe('markdown', () => {
  it('shows agent screenshots from the agent', () => {
    expect(markdown('![food page](shots/20261220-food.png)')).toBe(
      '<p><a class="shot" href="/agent/shots/20261220-food.png" target="_blank" rel="noopener">' +
        '<img src="/agent/shots/20261220-food.png" alt="food page" loading="lazy"></a></p>',
    );
  });

  it('leaves other images as text', () => {
    expect(markdown('![x](https://evil.example/a.png) ![y](shots/../hub.db)')).not.toContain('<img');
  });
});
