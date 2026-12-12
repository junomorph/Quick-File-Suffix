import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeAutoCreateFileName,
  computeNewFileName,
  normalizeRelativeDir,
  resolveRule,
  SuffixRule,
} from '../suffixLogic';

describe('normalizeRelativeDir', () => {
  it('normalizes root representations to empty string', () => {
    assert.equal(normalizeRelativeDir(''), '');
    assert.equal(normalizeRelativeDir('.'), '');
    assert.equal(normalizeRelativeDir('./'), '');
    assert.equal(normalizeRelativeDir('/'), '');
  });

  it('normalizes slashes and relative prefixes', () => {
    assert.equal(normalizeRelativeDir('src\\components\\'), 'src/components');
    assert.equal(normalizeRelativeDir('./src/components/'), 'src/components');
    assert.equal(normalizeRelativeDir('/src/components'), 'src/components');
    assert.equal(normalizeRelativeDir('src//components'), 'src/components');
  });
});

describe('resolveRule', () => {
  it('matches exact directory when recursive is false', () => {
    const rules: SuffixRule[] = [
      { directory: 'src', suffix: '.bak', recursive: false },
    ];

    assert.deepEqual(resolveRule('src', rules, '.default', 'toggle', false), {
      suffix: '.bak',
      mode: 'toggle',
      autoOnCreate: false,
      matchedRuleIndex: 0,
    });

    assert.deepEqual(resolveRule('src/nested', rules, '.default', 'toggle', false), {
      suffix: '.default',
      mode: 'toggle',
      autoOnCreate: false,
      matchedRuleIndex: -1,
    });
  });

  it('matches subdirectories when recursive is true, without matching prefix-similar sibling dirs', () => {
    const rules: SuffixRule[] = [
      { directory: 'src', suffix: '.bak', recursive: true },
    ];

    assert.equal(resolveRule('src/a/b', rules, '', 'toggle', false).suffix, '.bak');
    assert.equal(resolveRule('src2', rules, '.default', 'toggle', false).suffix, '.default');
  });

  it('prefers deepest matching directory', () => {
    const rules: SuffixRule[] = [
      { directory: 'src', suffix: '.src', recursive: true },
      { directory: 'src/components', suffix: '.comp', recursive: true },
      { directory: '.', suffix: '.root', recursive: true },
    ];

    assert.equal(resolveRule('src/components/ui', rules, '', 'toggle', false).suffix, '.comp');
    assert.equal(resolveRule('src/utils', rules, '', 'toggle', false).suffix, '.src');
    assert.equal(resolveRule('other', rules, '', 'toggle', false).suffix, '.root');
  });

  it('prefers non-recursive exact rule over recursive rule at the same depth', () => {
    const rules: SuffixRule[] = [
      { directory: 'src/components', suffix: '.recursive', recursive: true },
      { directory: 'src/components', suffix: '.exact', recursive: false },
    ];

    assert.equal(resolveRule('src/components', rules, '', 'toggle', false).suffix, '.exact');
    assert.equal(resolveRule('src/components/sub', rules, '', 'toggle', false).suffix, '.recursive');
  });

  it('prefers earlier rule when depth and recursive are identical', () => {
    const rules: SuffixRule[] = [
      { directory: 'src', suffix: '.first', recursive: true },
      { directory: './src/', suffix: '.second', recursive: true },
    ];

    assert.equal(resolveRule('src/a', rules, '', 'toggle', false).suffix, '.first');
  });

  it('inherits defaultMode when rule mode is omitted and respects rule mode override', () => {
    const rules: SuffixRule[] = [
      { directory: 'src', suffix: '.disabled', recursive: true },
      { directory: 'src/tests', suffix: '.spec', recursive: true, mode: 'forceBeforeExt' },
    ];

    assert.deepEqual(resolveRule('src', rules, '', 'force', false), {
      suffix: '.disabled',
      mode: 'force',
      autoOnCreate: false,
      matchedRuleIndex: 0,
    });

    assert.deepEqual(resolveRule('src/tests', rules, '', 'force', false), {
      suffix: '.spec',
      mode: 'forceBeforeExt',
      autoOnCreate: false,
      matchedRuleIndex: 1,
    });
  });

  it('supports case-insensitive matching when enabled (Windows)', () => {
    const rules: SuffixRule[] = [
      { directory: 'Src/Components', suffix: '.bak', recursive: true },
    ];

    assert.equal(resolveRule('src/components/btn', rules, '', 'toggle', true).suffix, '.bak');
    assert.equal(resolveRule('src/components/btn', rules, '.def', 'toggle', false).suffix, '.def');
  });

  it('supports ** globstar matching zero or more intermediate directories', () => {
    const rules: SuffixRule[] = [
      { directory: 'A/B/**/C', suffix: '.hit', recursive: false },
    ];

    assert.equal(resolveRule('A/B/C', rules, '', 'toggle', false).suffix, '.hit');
    assert.equal(resolveRule('A/B/x/C', rules, '', 'toggle', false).suffix, '.hit');
    assert.equal(resolveRule('A/B/x/y/z/C', rules, '', 'toggle', false).suffix, '.hit');
    assert.equal(resolveRule('A/B/x/C/sub', rules, '.def', 'toggle', false).suffix, '.def');
    assert.equal(resolveRule('A/C', rules, '.def', 'toggle', false).suffix, '.def');
  });

  it('supports leading **/ and combines glob with recursive: true', () => {
    const rules: SuffixRule[] = [
      { directory: '**/mocks', suffix: '.mock', recursive: true },
    ];

    assert.equal(resolveRule('mocks', rules, '', 'toggle', false).suffix, '.mock');
    assert.equal(resolveRule('packages/app/mocks', rules, '', 'toggle', false).suffix, '.mock');
    assert.equal(resolveRule('packages/app/mocks/nested/deep', rules, '', 'toggle', false).suffix, '.mock');
    assert.equal(resolveRule('packages/app/src', rules, '.def', 'toggle', false).suffix, '.def');
  });

  it('supports single-segment * and partial segment wildcards', () => {
    const rules: SuffixRule[] = [
      { directory: 'A/*/C', suffix: '.single', recursive: false },
      { directory: 'src/feature-*/components', suffix: '.feat', recursive: false },
    ];

    assert.equal(resolveRule('A/x/C', rules, '', 'toggle', false).suffix, '.single');
    assert.equal(resolveRule('A/C', rules, '.def', 'toggle', false).suffix, '.def');
    assert.equal(resolveRule('A/x/y/C', rules, '.def', 'toggle', false).suffix, '.def');

    assert.equal(resolveRule('src/feature-auth/components', rules, '', 'toggle', false).suffix, '.feat');
    assert.equal(resolveRule('src/other/components', rules, '.def', 'toggle', false).suffix, '.def');
  });

  it('prioritizes specificity: more literals > more * > fewer ** > non-recursive > list order', () => {
    const rules: SuffixRule[] = [
      { directory: '**/C', suffix: '.glob-only', recursive: false },
      { directory: 'A/**/C', suffix: '.a-glob-c', recursive: false },
      { directory: 'A/*/C', suffix: '.a-star-c', recursive: false },
      { directory: 'A/B/C', suffix: '.exact-abc', recursive: false },
      { directory: 'A/C', suffix: '.exact-ac', recursive: false },
    ];

    assert.equal(resolveRule('A/B/C', rules, '', 'toggle', false).suffix, '.exact-abc');
    assert.equal(resolveRule('A/X/C', rules, '', 'toggle', false).suffix, '.a-star-c');
    assert.equal(resolveRule('A/X/Y/C', rules, '', 'toggle', false).suffix, '.a-glob-c');
    assert.equal(resolveRule('A/C', rules, '', 'toggle', false).suffix, '.exact-ac');
    assert.equal(resolveRule('Z/C', rules, '', 'toggle', false).suffix, '.glob-only');
  });

  it('supports case-insensitive wildcard matching on Windows', () => {
    const rules: SuffixRule[] = [
      { directory: 'Packages/**/Feature-*/Mocks', suffix: '.win', recursive: false },
    ];

    assert.equal(
      resolveRule('packages/web/feature-login/mocks', rules, '', 'toggle', true).suffix,
      '.win'
    );
    assert.equal(
      resolveRule('packages/web/feature-login/mocks', rules, '.def', 'toggle', false).suffix,
      '.def'
    );
  });

  it('resolves autoOnCreate per rule and falls back to defaultAutoOnCreate', () => {
    const rules: SuffixRule[] = [
      { directory: 'src/on', suffix: '.ts', autoOnCreate: true },
      { directory: 'src/off', suffix: '.ts', autoOnCreate: false },
      { directory: 'src/inherit', suffix: '.ts' },
    ];

    assert.equal(resolveRule('src/on', rules, '', 'toggle', false, false).autoOnCreate, true);
    assert.equal(resolveRule('src/off', rules, '', 'toggle', false, true).autoOnCreate, false);
    assert.equal(resolveRule('src/inherit', rules, '', 'toggle', false, true).autoOnCreate, true);
    assert.equal(resolveRule('src/inherit', rules, '', 'toggle', false, false).autoOnCreate, false);
    assert.equal(resolveRule('other', rules, '.bak', 'toggle', false, true).autoOnCreate, true);
  });
});

describe('computeNewFileName', () => {
  it('toggles suffix at the end in toggle mode', () => {
    assert.equal(computeNewFileName('foo.ts', '.bak', 'toggle'), 'foo.ts.bak');
    assert.equal(computeNewFileName('foo.ts.bak', '.bak', 'toggle'), 'foo.ts');
  });

  it('refuses to produce an empty filename in toggle mode', () => {
    assert.equal(computeNewFileName('.bak', '.bak', 'toggle'), null);
  });

  it('always appends suffix at the end in force mode', () => {
    assert.equal(computeNewFileName('foo.ts', '.bak', 'force'), 'foo.ts.bak');
    assert.equal(computeNewFileName('foo.ts.bak', '.bak', 'force'), 'foo.ts.bak.bak');
  });

  it('inserts suffix before existing extension in forceBeforeExt mode', () => {
    assert.equal(computeNewFileName('foo.ts', '.spec', 'forceBeforeExt'), 'foo.spec.ts');
    assert.equal(computeNewFileName('archive.tar.gz', '.old', 'forceBeforeExt'), 'archive.tar.old.gz');
    assert.equal(computeNewFileName('README', '.bak', 'forceBeforeExt'), 'README.bak');
    assert.equal(computeNewFileName('.gitignore', '.bak', 'forceBeforeExt'), '.gitignore.bak');
    assert.equal(computeNewFileName('.env.local', '.bak', 'forceBeforeExt'), '.env.bak.local');
  });

  it('returns null for empty suffix or suffix containing path separators', () => {
    assert.equal(computeNewFileName('foo.ts', '', 'toggle'), null);
    assert.equal(computeNewFileName('foo.ts', 'a/b', 'force'), null);
    assert.equal(computeNewFileName('foo.ts', 'a\\b', 'force'), null);
  });
});

describe('computeAutoCreateFileName', () => {
  it('appends suffix when not already ending with suffix (toggle/force)', () => {
    assert.equal(computeAutoCreateFileName('foo', '.ts', 'toggle'), 'foo.ts');
    assert.equal(computeAutoCreateFileName('foo.json', '.bak', 'toggle'), 'foo.json.bak');
    assert.equal(computeAutoCreateFileName('foo', '.ts', 'force'), 'foo.ts');
  });

  it('skips when filename already ends with suffix', () => {
    assert.equal(computeAutoCreateFileName('foo.ts', '.ts', 'toggle'), null);
    assert.equal(computeAutoCreateFileName('foo.ts', '.ts', 'force'), null);
  });

  it('inserts before ext in forceBeforeExt mode and skips if already present', () => {
    assert.equal(computeAutoCreateFileName('foo.ts', '.spec', 'forceBeforeExt'), 'foo.spec.ts');
    assert.equal(computeAutoCreateFileName('foo', '.spec', 'forceBeforeExt'), 'foo.spec');
    assert.equal(computeAutoCreateFileName('foo.spec.ts', '.spec', 'forceBeforeExt'), null);
    assert.equal(computeAutoCreateFileName('foo.spec', '.spec', 'forceBeforeExt'), null);
  });

  it('returns null for empty or invalid suffix', () => {
    assert.equal(computeAutoCreateFileName('foo', '', 'toggle'), null);
    assert.equal(computeAutoCreateFileName('foo', 'a/b', 'toggle'), null);
  });
});
