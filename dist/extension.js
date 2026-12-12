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
exports.activate = activate;
exports.deactivate = deactivate;
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
const suffixLogic_1 = require("./suffixLogic");
function isCommandInvocationArgs(value) {
    return (typeof value === 'object' &&
        value !== null &&
        !(value instanceof vscode.Uri) &&
        'source' in value);
}
async function getExplorerSelectedUris() {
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
    }
    finally {
        await vscode.env.clipboard.writeText(previousClipboard);
    }
}
async function resolveTargetUris(firstArg, selectedUris) {
    if (Array.isArray(selectedUris) && selectedUris.length > 0) {
        return selectedUris.filter((u) => u instanceof vscode.Uri);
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
async function pathExists(uri) {
    try {
        await vscode.workspace.fs.stat(uri);
        return true;
    }
    catch {
        return false;
    }
}
async function filterFilesOnly(uris) {
    const seen = new Set();
    const files = [];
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
        }
        catch {
            // Ignore inaccessible or non-existent paths
        }
    }
    return files;
}
async function applySuffixCommand(firstArg, selectedUris) {
    const rawUris = await resolveTargetUris(firstArg, selectedUris);
    if (rawUris.length === 0) {
        vscode.window.showInformationMessage('Quick File Suffix: 対象のファイルが見つかりませんでした。');
        return;
    }
    const fileUris = await filterFilesOnly(rawUris);
    if (fileUris.length === 0) {
        return;
    }
    const edit = new vscode.WorkspaceEdit();
    const plannedTargets = new Set();
    const conflicts = [];
    const invalidSuffixes = [];
    let noSuffixCount = 0;
    let renameCount = 0;
    for (const uri of fileUris) {
        const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);
        const config = vscode.workspace.getConfiguration('quickFileSuffix', uri);
        const rules = config.get('rules', []);
        const defaultSuffix = config.get('defaultSuffix', '');
        const defaultMode = (0, suffixLogic_1.sanitizeMode)(config.get('defaultMode', 'toggle'), 'toggle');
        const parentDir = path.dirname(uri.fsPath);
        const fileName = path.basename(uri.fsPath);
        let resolvedSuffix;
        let resolvedMode;
        if (workspaceFolder) {
            const relativeDir = path.relative(workspaceFolder.uri.fsPath, parentDir);
            const resolved = (0, suffixLogic_1.resolveRule)(relativeDir, rules, defaultSuffix, defaultMode);
            resolvedSuffix = resolved.suffix;
            resolvedMode = resolved.mode;
        }
        else {
            // File outside any workspace folder falls back to defaultSuffix / defaultMode
            resolvedSuffix = defaultSuffix;
            resolvedMode = defaultMode;
        }
        if (!resolvedSuffix) {
            noSuffixCount++;
            continue;
        }
        if (resolvedSuffix.includes('/') || resolvedSuffix.includes('\\')) {
            invalidSuffixes.push(resolvedSuffix);
            continue;
        }
        const newFileName = (0, suffixLogic_1.computeNewFileName)(fileName, resolvedSuffix, resolvedMode);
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
    }
    else if (noSuffixCount === fileUris.length && conflicts.length === 0 && invalidSuffixes.length === 0) {
        vscode.window.showInformationMessage('Quick File Suffix: 適用する文字列が設定されていないため、変更を行いませんでした。');
    }
    if (conflicts.length > 0) {
        vscode.window.showWarningMessage(`Quick File Suffix: 同名ファイルがすでに存在するためスキップしました: ${conflicts.join(', ')}`);
    }
    if (invalidSuffixes.length > 0) {
        vscode.window.showWarningMessage(`Quick File Suffix: パス区切り文字を含む文字列は使用できません: ${invalidSuffixes.join(', ')}`);
    }
}
function activate(context) {
    const disposable = vscode.commands.registerCommand('quickFileSuffix.apply', applySuffixCommand);
    context.subscriptions.push(disposable);
}
function deactivate() {
    // Nothing to clean up
}
//# sourceMappingURL=extension.js.map