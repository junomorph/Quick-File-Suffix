import * as path from 'path';
import * as vscode from 'vscode';
import {
  computeAutoCreateFileName,
  computeNewFileName,
  RenameMode,
  resolveRule,
  sanitizeMode,
  SuffixRule,
} from './suffixLogic';

interface CommandInvocationArgs {
  source?: 'explorer' | 'editor';
}

function isCommandInvocationArgs(value: unknown): value is CommandInvocationArgs {
  return (
    typeof value === 'object' &&
    value !== null &&
    !(value instanceof vscode.Uri) &&
    'source' in value
  );
}

async function getExplorerSelectedUris(): Promise<vscode.Uri[]> {
  const previousClipboard = await vscode.env.clipboard.readText();
  try {
    await vscode.env.clipboard.writeText('');
    await vscode.commands.executeCommand('copyFilePath');
    const copied = await vscode.env.clipboard.readText();
    if (!copied.trim()) {
      return [];
    }

    const lines = copied
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    return lines.map((filePath) => vscode.Uri.file(filePath));
  } finally {
    await vscode.env.clipboard.writeText(previousClipboard);
  }
}

async function resolveTargetUris(
  firstArg?: vscode.Uri | CommandInvocationArgs,
  selectedUris?: vscode.Uri[]
): Promise<vscode.Uri[]> {
  if (Array.isArray(selectedUris) && selectedUris.length > 0) {
    return selectedUris.filter((u): u is vscode.Uri => u instanceof vscode.Uri);
  }

  if (firstArg instanceof vscode.Uri) {
    return [firstArg];
  }

  if (isCommandInvocationArgs(firstArg) && firstArg.source === 'explorer') {
    const explorerUris = await getExplorerSelectedUris();
    if (explorerUris.length > 0) {
      return explorerUris;
    }
  }

  const activeUri = vscode.window.activeTextEditor?.document.uri;
  if (activeUri) {
    return [activeUri];
  }

  return [];
}

async function pathExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

async function filterFilesOnly(uris: readonly vscode.Uri[]): Promise<vscode.Uri[]> {
  const seen = new Set<string>();
  const files: vscode.Uri[] = [];

  for (const uri of uris) {
    if (uri.scheme !== 'file') {
      continue;
    }

    const dedupeKey = process.platform === 'win32' ? uri.fsPath.toLowerCase() : uri.fsPath;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if ((stat.type & vscode.FileType.File) !== 0 && (stat.type & vscode.FileType.Directory) === 0) {
        files.push(uri);
      }
    } catch {
      // Ignore inaccessible or non-existent paths
    }
  }

  return files;
}

async function applySuffixToFiles(
  fileUris: readonly vscode.Uri[],
  options: { isAutoCreate: boolean }
): Promise<void> {
  if (fileUris.length === 0) {
    return;
  }

  const edit = new vscode.WorkspaceEdit();
  const plannedTargets = new Set<string>();
  const conflicts: string[] = [];
  const invalidSuffixes: string[] = [];
  let noSuffixCount = 0;
  let renameCount = 0;

  for (const uri of fileUris) {
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);
    const config = vscode.workspace.getConfiguration('quickFileSuffix', uri);

    const rules = config.get<SuffixRule[]>('rules', []);
    const defaultSuffix = config.get<string>('defaultSuffix', '');
    const defaultMode: RenameMode = sanitizeMode(config.get<string>('defaultMode', 'toggle'), 'toggle');
    const defaultAutoOnCreate = Boolean(config.get<boolean>('defaultAutoOnCreate', false));

    const parentDir = path.dirname(uri.fsPath);
    const fileName = path.basename(uri.fsPath);

    let resolvedSuffix: string;
    let resolvedMode: RenameMode;
    let resolvedAutoOnCreate: boolean;

    if (workspaceFolder) {
      const relativeDir = path.relative(workspaceFolder.uri.fsPath, parentDir);
      const resolved = resolveRule(
        relativeDir,
        rules,
        defaultSuffix,
        defaultMode,
        process.platform === 'win32',
        defaultAutoOnCreate
      );
      resolvedSuffix = resolved.suffix;
      resolvedMode = resolved.mode;
      resolvedAutoOnCreate = resolved.autoOnCreate;
    } else {
      resolvedSuffix = defaultSuffix;
      resolvedMode = defaultMode;
      resolvedAutoOnCreate = defaultAutoOnCreate;
    }

    if (options.isAutoCreate && !resolvedAutoOnCreate) {
      continue;
    }

    if (!resolvedSuffix) {
      noSuffixCount++;
      continue;
    }

    if (resolvedSuffix.includes('/') || resolvedSuffix.includes('\\')) {
      invalidSuffixes.push(resolvedSuffix);
      continue;
    }

    const newFileName = options.isAutoCreate
      ? computeAutoCreateFileName(fileName, resolvedSuffix, resolvedMode)
      : computeNewFileName(fileName, resolvedSuffix, resolvedMode);

    if (!newFileName || newFileName === fileName) {
      continue;
    }

    const targetFsPath = path.join(parentDir, newFileName);
    const targetUri = vscode.Uri.file(targetFsPath);
    const targetKey = process.platform === 'win32' ? targetFsPath.toLowerCase() : targetFsPath;

    if (plannedTargets.has(targetKey) || (await pathExists(targetUri))) {
      conflicts.push(newFileName);
      continue;
    }

    plannedTargets.add(targetKey);
    edit.renameFile(uri, targetUri, { overwrite: false });
    renameCount++;
  }

  if (renameCount > 0) {
    const applied = await vscode.workspace.applyEdit(edit);
    if (!applied) {
      vscode.window.showErrorMessage('Quick File Suffix: ファイルのリネームに失敗しました。');
    }
  } else if (
    !options.isAutoCreate &&
    noSuffixCount === fileUris.length &&
    conflicts.length === 0 &&
    invalidSuffixes.length === 0
  ) {
    vscode.window.showInformationMessage(
      'Quick File Suffix: 適用する文字列が設定されていないため、変更を行いませんでした。'
    );
  }

  if (conflicts.length > 0) {
    vscode.window.showWarningMessage(
      `Quick File Suffix: 同名ファイルがすでに存在するためスキップしました: ${conflicts.join(', ')}`
    );
  }

  if (invalidSuffixes.length > 0) {
    vscode.window.showWarningMessage(
      `Quick File Suffix: パス区切り文字を含む文字列は使用できません: ${invalidSuffixes.join(', ')}`
    );
  }
}

async function applySuffixCommand(
  firstArg?: vscode.Uri | CommandInvocationArgs,
  selectedUris?: vscode.Uri[]
): Promise<void> {
  const rawUris = await resolveTargetUris(firstArg, selectedUris);
  if (rawUris.length === 0) {
    vscode.window.showInformationMessage('Quick File Suffix: 対象のファイルが見つかりませんでした。');
    return;
  }

  const fileUris = await filterFilesOnly(rawUris);
  await applySuffixToFiles(fileUris, { isAutoCreate: false });
}

async function handleDidCreateFiles(event: vscode.FileCreateEvent): Promise<void> {
  if (event.files.length === 0) {
    return;
  }

  const fileUris = await filterFilesOnly(event.files);
  await applySuffixToFiles(fileUris, { isAutoCreate: true });
}

export function activate(context: vscode.ExtensionContext): void {
  const commandDisposable = vscode.commands.registerCommand(
    'quickFileSuffix.apply',
    applySuffixCommand
  );
  const createFilesDisposable = vscode.workspace.onDidCreateFiles(handleDidCreateFiles);

  context.subscriptions.push(commandDisposable, createFilesDisposable);
}

export function deactivate(): void {
  // Nothing to clean up
}
