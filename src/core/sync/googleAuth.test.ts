import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('Google token storage', () => {
  beforeEach(() => { localStorage.clear(); vi.resetModules(); });

  it('survives reopening the app until it expires', async () => {
    const a = await import('./googleAuth');
    a._setTokenForTests('tok', 3_600_000);
    vi.resetModules();
    const b = await import('./googleAuth'); // fresh module = app opened again
    expect(b.hasValidToken()).toBe(true);
    expect(await b.getAccessToken('id', false)).toBe('tok');
  });

  it('expired or cleared tokens are not reused', async () => {
    const a = await import('./googleAuth');
    a._setTokenForTests('old', 30_000); // inside the 1-minute safety margin
    expect(a.hasValidToken()).toBe(false);
    a._setTokenForTests('tok');
    a.clearToken();
    vi.resetModules();
    const b = await import('./googleAuth');
    await expect(b.getAccessToken('id', false)).rejects.toThrow('Perlu log masuk Google');
  });

  it('sign out forgets the token and the remembered account', async () => {
    localStorage.setItem('mitsusa.googleAccount', JSON.stringify('sa@example.com'));
    const a = await import('./googleAuth');
    expect(a.rememberedAccount()).toBe('sa@example.com');
    a._setTokenForTests('tok');
    a.signOut();
    expect(a.rememberedAccount()).toBeNull();
    expect(localStorage.getItem('mitsusa.googleToken')).toBeNull();
  });
});
