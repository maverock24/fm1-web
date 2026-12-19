import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const pkgPath = fileURLToPath(new URL('../package.json', import.meta.url));
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe('toolchain pins', () => {
  it('chains the gate in the check script', () => {
    expect(pkg.scripts.check).toBe(
      'npm run typecheck && npm run lint && npm run test:ci',
    );
  });

  it('pins TypeScript to ~6.0', () => {
    expect(pkg.devDependencies.typescript.startsWith('~6.0')).toBe(true);
  });

  it('pins React and React DOM to 19.3.1', () => {
    expect(pkg.dependencies.react).toBe('19.3.1');
    expect(pkg.dependencies['react-dom']).toBe('19.3.1');
  });
});
