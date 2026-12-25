import { describe, expect, it } from 'vitest';
import { isUuid, safeExternalUrl, sanitizeSearchTerm } from '@/lib/supabase/security';

describe('security input guards', () => {
  it('removes PostgREST filter operators from search input and bounds length', () => {
    expect(sanitizeSearchTerm('name),id.neq.null,foo*%_')).toBe('nameidneqnullfoo');
    expect(sanitizeSearchTerm('  React   Next  ')).toBe('React Next');
    expect(sanitizeSearchTerm('x'.repeat(100))).toHaveLength(64);
  });

  it('only allows HTTP(S) external links', () => {
    expect(safeExternalUrl('github.com/nearnow')).toBe('https://github.com/nearnow');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<svg/onload=alert(1)>')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
  });

  it('validates UUID path identifiers', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
  });
});
