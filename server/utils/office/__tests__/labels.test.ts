import { describe, expect, it } from 'vitest';
import { buildLabels } from '../labels';

describe('buildLabels', () => {
  const labels = buildLabels(
    { waiter: { name: 'Bald Waiter', type: 'background' } },
    {
      jim: { name: 'Jim Halpert', type: 'main' },
      'david-wallace': { name: 'David Wallace', type: 'main', short_name: 'David Wallace' },
      hide: { name: 'Hidetoshi Hasegawa', type: 'recurring', short_name: 'Hide' },
      jake: { name: 'Jake Palmer', type: 'recurring' },
    },
  );

  it.each([
    ['jim', 'Jim'],
    ['david-wallace', 'David Wallace'],
    ['hide', 'Hide'],
    ['jake', 'Jake Palmer'],
    ['waiter', 'Bald Waiter'],
  ])('labels %s as %s', (slug, label) => {
    expect(labels[slug]!.name).toBe(label);
  });
});
