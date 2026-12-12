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
exports.sanitizeMode = sanitizeMode;
exports.normalizeRelativeDir = normalizeRelativeDir;
exports.resolveRule = resolveRule;
exports.computeNewFileName = computeNewFileName;
const path = __importStar(require("path"));
const VALID_MODES = new Set([
    'toggle',
    'force',
    'forceBeforeExt',
]);
function sanitizeMode(mode, fallback = 'toggle') {
    if (typeof mode === 'string' && VALID_MODES.has(mode)) {
        return mode;
    }
    return fallback;
}
/**
 * Normalizes a workspace-relative directory path or glob pattern to POSIX style
 * with no leading/trailing slashes. Root directory ("", ".", "./", "/") is normalized to "".
 */
function normalizeRelativeDir(dir) {
    const posix = dir.trim().replace(/\\/g, '/');
    if (!posix || posix === '.' || posix === './' || posix === '/') {
        return '';
    }
    let normalized = path.posix.normalize(posix);
    normalized = normalized.replace(/^\/+/, '').replace(/\/+$/, '');
    if (!normalized || normalized === '.') {
        return '';
    }
    return normalized;
}
function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function matchSegment(actual, pattern, caseInsensitive) {
    if (pattern === '*') {
        return true;
    }
    if (!pattern.includes('*')) {
        return caseInsensitive ? actual.toLowerCase() === pattern.toLowerCase() : actual === pattern;
    }
    const regexSource = '^' + pattern.split('*').map(escapeRegExp).join('.*') + '$';
    const regex = new RegExp(regexSource, caseInsensitive ? 'i' : '');
    return regex.test(actual);
}
function matchDirectoryPattern(actualSegments, patternSegments, recursive, caseInsensitive) {
    const effectivePattern = recursive && patternSegments[patternSegments.length - 1] !== '**'
        ? [...patternSegments, '**']
        : patternSegments;
    const m = actualSegments.length;
    const n = effectivePattern.length;
    const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(false));
    dp[0][0] = true;
    for (let j = 1; j <= n; j++) {
        if (effectivePattern[j - 1] === '**') {
            dp[0][j] = dp[0][j - 1];
        }
    }
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const pat = effectivePattern[j - 1];
            if (pat === '**') {
                dp[i][j] = dp[i][j - 1] || dp[i - 1][j];
            }
            else {
                dp[i][j] =
                    dp[i - 1][j - 1] && matchSegment(actualSegments[i - 1], pat, caseInsensitive);
            }
        }
    }
    return dp[m][n];
}
function computeSpecificity(patternSegments, recursive) {
    let literalCount = 0;
    let singleWildcardCount = 0;
    let globstarCount = 0;
    for (const seg of patternSegments) {
        if (seg === '**') {
            globstarCount++;
        }
        else if (seg.includes('*')) {
            singleWildcardCount++;
        }
        else {
            literalCount++;
        }
    }
    return { literalCount, singleWildcardCount, globstarCount, recursive };
}
function isMoreSpecific(candidate, current) {
    if (candidate.literalCount !== current.literalCount) {
        return candidate.literalCount > current.literalCount;
    }
    if (candidate.singleWildcardCount !== current.singleWildcardCount) {
        return candidate.singleWildcardCount > current.singleWildcardCount;
    }
    if (candidate.globstarCount !== current.globstarCount) {
        return candidate.globstarCount < current.globstarCount;
    }
    if (candidate.recursive !== current.recursive) {
        return !candidate.recursive;
    }
    return false;
}
/**
 * Resolves the effective suffix and mode for a file located at `fileRelativeDir`
 * (the file's parent directory relative to the workspace root).
 *
 * Supports glob wildcards in `rule.directory`:
 * - `**`: matches zero or more intermediate directory segments
 * - `*`: matches any single directory segment (or partial segment, e.g. `feature-*`)
 *
 * Matching priority:
 * 1. Higher number of literal (non-wildcard) directory segments
 * 2. Higher number of `*` (single-segment wildcard) segments
 * 3. Lower number of `**` (globstar) segments
 * 4. Exact directory rule (`recursive: false`) over recursive rule (`recursive: true`)
 * 5. Earlier entry in the `rules` array
 */
function resolveRule(fileRelativeDir, rules, defaultSuffix, defaultMode = 'toggle', caseInsensitive = process.platform === 'win32') {
    const normalizedFileDir = normalizeRelativeDir(fileRelativeDir);
    const actualSegments = normalizedFileDir === '' ? [] : normalizedFileDir.split('/');
    const safeDefaultMode = sanitizeMode(defaultMode, 'toggle');
    let bestMatch = null;
    for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        if (!rule || typeof rule.directory !== 'string' || typeof rule.suffix !== 'string') {
            continue;
        }
        const ruleDir = normalizeRelativeDir(rule.directory);
        const patternSegments = ruleDir === '' ? [] : ruleDir.split('/');
        const recursive = Boolean(rule.recursive);
        if (!matchDirectoryPattern(actualSegments, patternSegments, recursive, caseInsensitive)) {
            continue;
        }
        const specificity = computeSpecificity(patternSegments, recursive);
        if (bestMatch === null || isMoreSpecific(specificity, bestMatch.specificity)) {
            bestMatch = { rule, index: i, specificity };
        }
    }
    if (bestMatch) {
        return {
            suffix: bestMatch.rule.suffix,
            mode: sanitizeMode(bestMatch.rule.mode, safeDefaultMode),
            matchedRuleIndex: bestMatch.index,
        };
    }
    return {
        suffix: defaultSuffix,
        mode: safeDefaultMode,
        matchedRuleIndex: -1,
    };
}
/**
 * Computes the new filename for a given basename, suffix, and rename mode.
 * Returns `null` if no rename should occur (e.g. empty suffix or invalid resulting filename).
 */
function computeNewFileName(fileName, suffix, mode) {
    if (!suffix) {
        return null;
    }
    if (suffix.includes('/') || suffix.includes('\\')) {
        return null;
    }
    switch (mode) {
        case 'toggle': {
            if (fileName.endsWith(suffix)) {
                const stripped = fileName.slice(0, fileName.length - suffix.length);
                return stripped.length > 0 ? stripped : null;
            }
            return fileName + suffix;
        }
        case 'force': {
            return fileName + suffix;
        }
        case 'forceBeforeExt': {
            const ext = path.posix.extname(fileName);
            if (!ext) {
                return fileName + suffix;
            }
            const base = fileName.slice(0, fileName.length - ext.length);
            return base + suffix + ext;
        }
    }
}
//# sourceMappingURL=suffixLogic.js.map