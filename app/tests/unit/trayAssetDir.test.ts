import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: {}, Menu: {}, Tray: class {}, nativeImage: {} }));
const { resolveTrayAssetDir } = await import('../../src/main/tray');

describe('tray asset dir (OP#3634)', () => {
  it('uses <resources>/tray in packaged builds', () => {
    expect(resolveTrayAssetDir(true, '/x/resources/app.asar', '/x/resources')).toBe(path.join('/x/resources', 'tray'));
  });

  it('uses <app>/assets/tray in dev', () => {
    expect(resolveTrayAssetDir(false, '/repo/app', '/ignored')).toBe(path.resolve('/repo/app', 'assets', 'tray'));
  });

  it('forge copies assets/tray as extraResource and the icons exist', () => {
    const forge = fs.readFileSync(path.resolve(__dirname, '../../forge.config.ts'), 'utf8');
    expect(forge).toMatch(/extraResource:\s*\[[^\]]*'assets\/tray'/);
    for (const f of ['bu-logo-16.png', 'bu-logo-32.png']) {
      expect(fs.existsSync(path.resolve(__dirname, '../../assets/tray', f))).toBe(true);
    }
  });
});
