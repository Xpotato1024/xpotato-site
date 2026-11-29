import { WorkspaceIcon } from "./WorkspaceIcon.js";

interface Props {
  authenticated: boolean;
  busy: boolean;
  hasIssues: boolean;
  synced: boolean;
  pr: { number: number; url: string } | null;
  onExport: () => void;
  onExportBundle: () => void;
  onSave: () => void;
  onCreatePR: () => void;
}

export function EditorActions({
  authenticated,
  busy,
  hasIssues,
  synced,
  pr,
  onExport,
  onExportBundle,
  onSave,
  onCreatePR,
}: Props) {
  return (
    <>
      <footer className="editor-actions">
        <button
          type="button"
          className="primary"
          disabled={!authenticated || busy || hasIssues}
          onClick={onSave}
        >
          原稿と添削を保存
        </button>
        <button type="button" disabled={!authenticated || busy || !synced} onClick={onCreatePR}>
          Draft PRを開く
        </button>
        <button type="button" onClick={onExport}>
          MDX書き出し
        </button>
        <button type="button" onClick={onExportBundle}>
          画像付きバックアップ
        </button>
      </footer>
      {pr && (
        <p className="pr-link">
          <a href={pr.url} target="_blank" rel="noreferrer">
            PR #{pr.number} をGitHubで確認
            <WorkspaceIcon name="external" />
          </a>
        </p>
      )}
      <p className="publication-note">
        Gitの原稿・PR履歴は公開されます。保存・PR作成だけではサイトに公開されません。
      </p>
    </>
  );
}
