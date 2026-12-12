import * as path from 'path';

export type RenameMode = 'toggle' | 'force' | 'forceBeforeExt';

export interface SuffixRule {
  directory: string;
  suffix: string;
  recursive?: boolean;
  mode?: RenameMode;
  autoOnCreate?: boolean;
}

export interface ResolvedRule {
  suffix: string;
  mode: RenameMode;
  autoOnCreate: boolean;
  matchedRuleIndex: number;
}

interface RuleSpecificity {
  literalCount: number;
  singleWildcardCount: number;
  globstarCount: number;
  recursive: boolean;
}

const VALID_MODES: ReadonlySet<string> = new Set<RenameMode>([
  'toggle',
  'force',
  'forceBeforeExt',
]);

export function sanitizeMode(mode: unknown, fallback: RenameMode = 'toggle'): RenameMode {
  if (typeof mode === 'string' && VALID_MODES.has(mode)) {
    return mode as RenameMode;
  }
  return fallback;
}

/**
 * Normalizes a workspace-relative directory path or glob pattern to POSIX style
 * with no leading/trailing slashes. Root directory ("", ".", "./", "/") is normalized to "".
 */
export function normalizeRelativeDir(dir: string): string {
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

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchSegment(actual: string, pattern: string, caseInsensitive: boolean): boolean {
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

function matchDirectoryPattern(
  actualSegments: readonly string[],
  patternSegments: readonly string[],
  recursive: boolean,
  caseInsensitive: boolean
): boolean {
  const effectivePattern =
    recursive && patternSegments[patternSegments.length - 1] !== '**'
      ? [...patternSegments, '**']
      : patternSegments;

  const m = actualSegments.length;
  const n = effectivePattern.length;

  const dp: boolean[][] = Array.from({ length: m + 1 }, () => Array<boolean>(n + 1).fill(false));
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
      } else {
        dp[i][j] =
          dp[i - 1][j - 1] && matchSegment(actualSegments[i - 1], pat, caseInsensitive);
      }
    }
  }

  return dp[m][n];
}

function computeSpecificity(
  patternSegments: readonly string[],
  recursive: boolean
): RuleSpecificity {
  let literalCount = 0;
  let singleWildcardCount = 0;
  let globstarCount = 0;

  for (const seg of patternSegments) {
    if (seg === '**') {
      globstarCount++;
    } else if (seg.includes('*')) {
      singleWildcardCount++;
    } else {
      literalCount++;
    }
  }

  return { literalCount, singleWildcardCount, globstarCount, recursive };
}

function isMoreSpecific(candidate: RuleSpecificity, current: RuleSpecificity): boolean {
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
export function resolveRule(
  fileRelativeDir: string,
  rules: readonly SuffixRule[],
  defaultSuffix: string,
  defaultMode: RenameMode = 'toggle',
  caseInsensitive: boolean = process.platform === 'win32',
  defaultAutoOnCreate: boolean = false
): ResolvedRule {
  const normalizedFileDir = normalizeRelativeDir(fileRelativeDir);
  const actualSegments = normalizedFileDir === '' ? [] : normalizedFileDir.split('/');
  const safeDefaultMode = sanitizeMode(defaultMode, 'toggle');

  let bestMatch: {
    rule: SuffixRule;
    index: number;
    specificity: RuleSpecificity;
  } | null = null;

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
    const autoOnCreate =
      typeof bestMatch.rule.autoOnCreate === 'boolean'
        ? bestMatch.rule.autoOnCreate
        : defaultAutoOnCreate;
    return {
      suffix: bestMatch.rule.suffix,
      mode: sanitizeMode(bestMatch.rule.mode, safeDefaultMode),
      autoOnCreate,
      matchedRuleIndex: bestMatch.index,
    };
  }

  return {
    suffix: defaultSuffix,
    mode: safeDefaultMode,
    autoOnCreate: defaultAutoOnCreate,
    matchedRuleIndex: -1,
  };
}

/**
 * Computes the new filename for a given basename, suffix, and rename mode.
 * Returns `null` if no rename should occur (e.g. empty suffix or invalid resulting filename).
 */
export function computeNewFileName(
  fileName: string,
  suffix: string,
  mode: RenameMode
): string | null {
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

/**
 * Computes the new filename when auto-applying a suffix on file creation.
 * Skips (returns `null`) if the filename already ends with `suffix`
 * (or, in `forceBeforeExt` mode, if the stem before the extension already ends with `suffix`).
 */
export function computeAutoCreateFileName(
  fileName: string,
  suffix: string,
  mode: RenameMode
): string | null {
  if (!suffix) {
    return null;
  }

  if (suffix.includes('/') || suffix.includes('\\')) {
    return null;
  }

  if (fileName.endsWith(suffix)) {
    return null;
  }

  if (mode === 'forceBeforeExt') {
    const ext = path.posix.extname(fileName);
    if (!ext) {
      return fileName + suffix;
    }
    const base = fileName.slice(0, fileName.length - ext.length);
    if (base.endsWith(suffix)) {
      return null;
    }
    return base + suffix + ext;
  }

  return fileName + suffix;
}
