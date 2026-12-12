# Quick File Suffix

日本語 | [English](#english)

エクスプローラーで選択中のファイル、またはエディタで編集中のファイルに対して、ディレクトリごとのルールに応じた文字列（主に拡張子を想定）をファイル名に素早く追加する VS Code 拡張機能です。

> [!IMPORTANT]
> AIを用いて実装されたプロジェクトです。
> Antigravity IDE / Gemini 4 Neon (Midium)

現段階ではVS Code Marketplace等には公開しておらず、ここでのみの公開です。ですが、そのうちMarketplaceでも出すと思います。

## インストールと使用
1. .vsixファイルをダウンロードし、VS Code内拡張機能タブの3点リーダーの「VSIX からのインストール」を押し、ダウンロードした.vsixファイルを選択。
2. VSCodeとワークスペースの設定をする

## 機能

- エクスプローラー（単一・複数ファイル選択）およびエディタから実行可能（フォルダは自動的にスキップ）
- ワークスペースの `.vscode/settings.json` でディレクトリ別のルールを設定可能（マルチルートワークスペース対応）
- 3種類の動作モード（ルールごと / デフォルトの両方で指定可能、省略時は `toggle`）:
  - `toggle`: 末尾に文字列が付いていなければ追加、付いていれば削除
  - `force`: 常にファイル名の末尾に追加
  - `forceBeforeExt`: 既存拡張子の手前に挿入（例: `foo.ts` → `foo.spec.ts`。拡張子なしや `.gitignore` 等は末尾に追加）
- 同名ファイルがすでに存在する場合は上書きせずスキップし、警告を表示
- エクスプローラーで新規ファイルを作成・確定したときに自動で suffix を付ける機能（ルール単位／デフォルトでオン・オフ可能）
- `WorkspaceEdit` を使用しているため、開いているタブが自動追従し `Ctrl+Z` で元に戻せます

## 使い方

- **ショートカットキー**: `Ctrl+Alt+E`（macOS: `Cmd+Alt+E`）
  - エクスプローラーにフォーカス中、またはエディタ編集中に使用できます
  - VS Code 標準の「キーボード ショートカット（`keybindings.json`）」から任意のキーに変更できます
- **コマンドパレット**: `Quick File Suffix: Apply Suffix`
- **右クリックメニュー**: エクスプローラー上のファイル、またはエディタタブの右クリックメニューから実行

## 設定例（`.vscode/settings.json`）

```json
{
  "quickFileSuffix.rules": [
    {
      "directory": "src/components",
      "suffix": ".disabled",
      "recursive": true,
      "mode": "toggle",
      "autoOnCreate": false
    },
    {
      "directory": "src/templates",
      "suffix": ".draft",
      "recursive": false,
      "mode": "forceBeforeExt"
    },
    {
      "directory": "packages/**/mocks",
      "suffix": ".mock",
      "recursive": true,
      "autoOnCreate": true
    }
  ],
  "quickFileSuffix.defaultSuffix": ".bak",
  "quickFileSuffix.defaultMode": "toggle",
  "quickFileSuffix.defaultAutoOnCreate": false
}
```

### 設定項目

| 設定キー | 型 | デフォルト | 説明 |
| --- | --- | --- | --- |
| `quickFileSuffix.rules` | `Array<Rule>` | `[]` | ディレクトリごとのルール一覧 |
| `quickFileSuffix.defaultSuffix` | `string` | `""` | どのルールにも一致しない階層で使う文字列（空文字なら何もしない） |
| `quickFileSuffix.defaultMode` | `"toggle" \| "force" \| "forceBeforeExt"` | `"toggle"` | ルールで `mode` を省略した場合、および `defaultSuffix` 使用時の動作モード |
| `quickFileSuffix.defaultAutoOnCreate` | `boolean` | `false` | ルールで `autoOnCreate` を省略した場合、および `defaultSuffix` 使用時の新規作成時自動付与設定 |

#### `Rule` オブジェクト

| プロパティ | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `directory` | `string` | 必須 | プロジェクトルートからの相対パスまたは glob パターン（ルートは `""` または `"."`）。`**`（0階層以上の任意ディレクトリ）および `*`（任意の1階層・部分一致）に対応 |
| `suffix` | `string` | 必須 | 追加・トグルする文字列 |
| `recursive` | `boolean` | 任意（`false`） | 配下のサブディレクトリにも適用するか |
| `mode` | `"toggle" \| "force" \| "forceBeforeExt"` | 任意 | このルールでの動作モード（省略時は `defaultMode`） |
| `autoOnCreate` | `boolean` | 任意 | エクスプローラーで新規ファイルを作成した際に自動で suffix を付けるか（省略時は `defaultAutoOnCreate`）。すでにその suffix が付いている場合はスキップ |

### ワイルドカード（glob）の例

- `A/B/**/C`: `A/B/C`、`A/B/x/C`、`A/B/x/y/C` に一致
- `**/C`: `C`、`A/C`、`A/B/C` に一致
- `A/*/C`: `A/x/C` に一致（`A/C` や `A/x/y/C` には不一致）
- `src/feature-*/components`: `src/feature-auth/components` などに一致

### 複数ルール一致時の優先順位

1. 固定ディレクトリ名（ワイルドカードを含まない階層）の数が多いルール
2. `*`（1階層ワイルドカード）の数が多いルール
3. `**` の数が少ないルール（例: `src/c` ＞ `src/**/c`）
4. `recursive: false`（完全一致）を優先
5. それでも同じ場合は `rules` 配列の上側を優先

## 開発・デバッグ

```powershell
npm install
npm run compile
npm test
```


VS Code でこのフォルダを開き、「実行とデバッグ」から動作を確認できます。

----
## English
> [!NOTE]
> WIP!
English README coming soon! For now, please translate the Japanese text above if needed. Thank you!
