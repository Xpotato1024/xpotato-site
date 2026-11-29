import {
  conflictHandoff,
  currentMainSync,
  formatSyncTime,
  mainSyncLabel,
  type MainSyncObservation,
} from "../data/draft-main.js";
import type { LocalDraft } from "../data/storage.js";
import { download } from "../shared/download.js";
import { WorkspaceIcon } from "./WorkspaceIcon.js";

function conflictReason(reason: string): string {
  const labels: Record<string, string> = {
    SAME_ARTICLE_CHANGED: "同じ記事が変更された",
    BOTH_SIDES_CHANGED: "両方で変更された",
    OUTSIDE_ARTICLE_SCOPE: "記事以外の変更がある",
    DRAFT_DELETION_OR_RENAME: "原稿が削除・移動された",
    CONTENT_ID_PATH_CONFLICT: "記事の識別情報が異なる",
    CONTENT_ID_PATH_CONFLICT_OR_STALE_INDEX: "記事目録が一致しない",
    DRAFT_CONTRACT_CHANGED: "編集契約が変わった",
    TAXONOMY_ID_CONFLICT: "分類IDが重複している",
    TAXONOMY_NAME_CONFLICT: "分類名が競合している",
    SERIES_CONFLICT: "連載設定が競合している",
  };
  return labels[reason] ?? "自動統合の対象外";
}

export function BranchSyncPanel({
  draft,
  observation,
  workingConflict,
  authenticated,
  busy,
  onSync,
}: {
  draft: LocalDraft;
  observation: MainSyncObservation | null;
  workingConflict: boolean;
  authenticated: boolean;
  busy: boolean;
  onSync: () => void;
}) {
  const state = currentMainSync(observation, draft);
  const conflict = state?.status === "conflict";
  return (
    <section className="branch-sync" aria-label="ブランチの同期">
      <div className="branch-sync-row">
        <div className="branch-sync-status" role="status">
          <strong>
            {workingConflict ? "作業ブランチ：競合あり" : mainSyncLabel(state, draft)}
          </strong>
          {state && (
            <time dateTime={state.checkedAt}>最終確認 {formatSyncTime(state.checkedAt)}</time>
          )}
        </div>
        <button
          type="button"
          disabled={busy || !authenticated || !draft.workingBranch || !draft.baseCommit}
          onClick={onSync}
        >
          <WorkspaceIcon name="refresh" />
          ブランチを同期
        </button>
      </div>
      {conflict && (
        <div className="branch-sync-details">
          <p className="muted">原稿・添削は端末に保持されています。</p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              download(
                "draft-main-conflict.json",
                new Blob([JSON.stringify(conflictHandoff(draft, state), null, 2)], {
                  type: "application/json",
                }),
              )
            }
          >
            競合情報を書き出す
          </button>
          <details>
            <summary>競合の詳細</summary>
            <ul>
              {state.conflicts.map((item) => (
                <li key={item.path} title={item.reason}>
                  {conflictReason(item.reason)}：{item.path}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  );
}
