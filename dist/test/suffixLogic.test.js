"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const assert = __importStar(require("node:assert/strict"));
const node_test_1 = require("node:test");
const suffixLogic_1 = require("../suffixLogic");
(0, node_test_1.describe)('normalizeRelativeDir', () => {
    (0, node_test_1.it)('normalizes root representations to empty string', () => {
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)(''), '');
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('.'), '');
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('./'), '');
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('/'), '');
    });
    (0, node_test_1.it)('normalizes slashes and relative prefixes', () => {
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('src\\components\\'), 'src/components');
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('./src/components/'), 'src/components');
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('/src/components'), 'src/components');
        assert.equal((0, suffixLogic_1.normalizeRelativeDir)('src//components'), 'src/components');
    });
});
(0, node_test_1.describe)('resolveRule', () => {
    (0, node_test_1.it)('matches exact directory when recursive is false', () => {
        const rules = [
            { directory: 'src', suffix: '.bak', recursive: false },
        ];
        assert.deepEqual((0, suffixLogic_1.resolveRule)('src', rules, '.default', 'toggle', false), {
            suffix: '.bak',
            mode: 'toggle',
            matchedRuleIndex: 0,
        });
        assert.deepEqual((0, suffixLogic_1.resolveRule)('src/nested', rules, '.default', 'toggle', false), {
            suffix: '.default',
            mode: 'toggle',
            matchedRuleIndex: -1,
        });
    });
    (0, node_test_1.it)('matches subdirectories when recursive is true, without matching prefix-similar sibling dirs', () => {
        const rules = [
            { directory: 'src', suffix: '.bak', recursive: true },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('src/a/b', rules, '', 'toggle', false).suffix, '.bak');
        assert.equal((0, suffixLogic_1.resolveRule)('src2', rules, '.default', 'toggle', false).suffix, '.default');
    });
    (0, node_test_1.it)('prefers deepest matching directory', () => {
        const rules = [
            { directory: 'src', suffix: '.src', recursive: true },
            { directory: 'src/components', suffix: '.comp', recursive: true },
            { directory: '.', suffix: '.root', recursive: true },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('src/components/ui', rules, '', 'toggle', false).suffix, '.comp');
        assert.equal((0, suffixLogic_1.resolveRule)('src/utils', rules, '', 'toggle', false).suffix, '.src');
        assert.equal((0, suffixLogic_1.resolveRule)('other', rules, '', 'toggle', false).suffix, '.root');
    });
    (0, node_test_1.it)('prefers non-recursive exact rule over recursive rule at the same depth', () => {
        const rules = [
            { directory: 'src/components', suffix: '.recursive', recursive: true },
            { directory: 'src/components', suffix: '.exact', recursive: false },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('src/components', rules, '', 'toggle', false).suffix, '.exact');
        assert.equal((0, suffixLogic_1.resolveRule)('src/components/sub', rules, '', 'toggle', false).suffix, '.recursive');
    });
    (0, node_test_1.it)('prefers earlier rule when depth and recursive are identical', () => {
        const rules = [
            { directory: 'src', suffix: '.first', recursive: true },
            { directory: './src/', suffix: '.second', recursive: true },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('src/a', rules, '', 'toggle', false).suffix, '.first');
    });
    (0, node_test_1.it)('inherits defaultMode when rule mode is omitted and respects rule mode override', () => {
        const rules = [
            { directory: 'src', suffix: '.disabled', recursive: true },
            { directory: 'src/tests', suffix: '.spec', recursive: true, mode: 'forceBeforeExt' },
        ];
        assert.deepEqual((0, suffixLogic_1.resolveRule)('src', rules, '', 'force', false), {
            suffix: '.disabled',
            mode: 'force',
            matchedRuleIndex: 0,
        });
        assert.deepEqual((0, suffixLogic_1.resolveRule)('src/tests', rules, '', 'force', false), {
            suffix: '.spec',
            mode: 'forceBeforeExt',
            matchedRuleIndex: 1,
        });
    });
    (0, node_test_1.it)('supports case-insensitive matching when enabled (Windows)', () => {
        const rules = [
            { directory: 'Src/Components', suffix: '.bak', recursive: true },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('src/components/btn', rules, '', 'toggle', true).suffix, '.bak');
        assert.equal((0, suffixLogic_1.resolveRule)('src/components/btn', rules, '.def', 'toggle', false).suffix, '.def');
    });
    (0, node_test_1.it)('supports ** globstar matching zero or more intermediate directories', () => {
        const rules = [
            { directory: 'A/B/**/C', suffix: '.hit', recursive: false },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('A/B/C', rules, '', 'toggle', false).suffix, '.hit');
        assert.equal((0, suffixLogic_1.resolveRule)('A/B/x/C', rules, '', 'toggle', false).suffix, '.hit');
        assert.equal((0, suffixLogic_1.resolveRule)('A/B/x/y/z/C', rules, '', 'toggle', false).suffix, '.hit');
        assert.equal((0, suffixLogic_1.resolveRule)('A/B/x/C/sub', rules, '.def', 'toggle', false).suffix, '.def');
        assert.equal((0, suffixLogic_1.resolveRule)('A/C', rules, '.def', 'toggle', false).suffix, '.def');
    });
    (0, node_test_1.it)('supports leading **/ and combines glob with recursive: true', () => {
        const rules = [
            { directory: '**/mocks', suffix: '.mock', recursive: true },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('mocks', rules, '', 'toggle', false).suffix, '.mock');
        assert.equal((0, suffixLogic_1.resolveRule)('packages/app/mocks', rules, '', 'toggle', false).suffix, '.mock');
        assert.equal((0, suffixLogic_1.resolveRule)('packages/app/mocks/nested/deep', rules, '', 'toggle', false).suffix, '.mock');
        assert.equal((0, suffixLogic_1.resolveRule)('packages/app/src', rules, '.def', 'toggle', false).suffix, '.def');
    });
    (0, node_test_1.it)('supports single-segment * and partial segment wildcards', () => {
        const rules = [
            { directory: 'A/*/C', suffix: '.single', recursive: false },
            { directory: 'src/feature-*/components', suffix: '.feat', recursive: false },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('A/x/C', rules, '', 'toggle', false).suffix, '.single');
        assert.equal((0, suffixLogic_1.resolveRule)('A/C', rules, '.def', 'toggle', false).suffix, '.def');
        assert.equal((0, suffixLogic_1.resolveRule)('A/x/y/C', rules, '.def', 'toggle', false).suffix, '.def');
        assert.equal((0, suffixLogic_1.resolveRule)('src/feature-auth/components', rules, '', 'toggle', false).suffix, '.feat');
        assert.equal((0, suffixLogic_1.resolveRule)('src/other/components', rules, '.def', 'toggle', false).suffix, '.def');
    });
    (0, node_test_1.it)('prioritizes specificity: more literals > more * > fewer ** > non-recursive > list order', () => {
        const rules = [
            { directory: '**/C', suffix: '.glob-only', recursive: false },
            { directory: 'A/**/C', suffix: '.a-glob-c', recursive: false },
            { directory: 'A/*/C', suffix: '.a-star-c', recursive: false },
            { directory: 'A/B/C', suffix: '.exact-abc', recursive: false },
            { directory: 'A/C', suffix: '.exact-ac', recursive: false },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('A/B/C', rules, '', 'toggle', false).suffix, '.exact-abc');
        assert.equal((0, suffixLogic_1.resolveRule)('A/X/C', rules, '', 'toggle', false).suffix, '.a-star-c');
        assert.equal((0, suffixLogic_1.resolveRule)('A/X/Y/C', rules, '', 'toggle', false).suffix, '.a-glob-c');
        assert.equal((0, suffixLogic_1.resolveRule)('A/C', rules, '', 'toggle', false).suffix, '.exact-ac');
        assert.equal((0, suffixLogic_1.resolveRule)('Z/C', rules, '', 'toggle', false).suffix, '.glob-only');
    });
    (0, node_test_1.it)('supports case-insensitive wildcard matching on Windows', () => {
        const rules = [
            { directory: 'Packages/**/Feature-*/Mocks', suffix: '.win', recursive: false },
        ];
        assert.equal((0, suffixLogic_1.resolveRule)('packages/web/feature-login/mocks', rules, '', 'toggle', true).suffix, '.win');
        assert.equal((0, suffixLogic_1.resolveRule)('packages/web/feature-login/mocks', rules, '.def', 'toggle', false).suffix, '.def');
    });
});
(0, node_test_1.describe)('computeNewFileName', () => {
    (0, node_test_1.it)('toggles suffix at the end in toggle mode', () => {
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts', '.bak', 'toggle'), 'foo.ts.bak');
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts.bak', '.bak', 'toggle'), 'foo.ts');
    });
    (0, node_test_1.it)('refuses to produce an empty filename in toggle mode', () => {
        assert.equal((0, suffixLogic_1.computeNewFileName)('.bak', '.bak', 'toggle'), null);
    });
    (0, node_test_1.it)('always appends suffix at the end in force mode', () => {
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts', '.bak', 'force'), 'foo.ts.bak');
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts.bak', '.bak', 'force'), 'foo.ts.bak.bak');
    });
    (0, node_test_1.it)('inserts suffix before existing extension in forceBeforeExt mode', () => {
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts', '.spec', 'forceBeforeExt'), 'foo.spec.ts');
        assert.equal((0, suffixLogic_1.computeNewFileName)('archive.tar.gz', '.old', 'forceBeforeExt'), 'archive.tar.old.gz');
        assert.equal((0, suffixLogic_1.computeNewFileName)('README', '.bak', 'forceBeforeExt'), 'README.bak');
        assert.equal((0, suffixLogic_1.computeNewFileName)('.gitignore', '.bak', 'forceBeforeExt'), '.gitignore.bak');
        assert.equal((0, suffixLogic_1.computeNewFileName)('.env.local', '.bak', 'forceBeforeExt'), '.env.bak.local');
    });
    (0, node_test_1.it)('returns null for empty suffix or suffix containing path separators', () => {
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts', '', 'toggle'), null);
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts', 'a/b', 'force'), null);
        assert.equal((0, suffixLogic_1.computeNewFileName)('foo.ts', 'a\\b', 'force'), null);
    });
});
//# sourceMappingURL=suffixLogic.test.js.map