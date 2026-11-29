import { describe, expect, it } from "vitest";
import { parseDraft, updateDraft } from "@xpotato/editor-core/draft";
import { createLocalDraft } from "../features/drafts/model.js";
import { acceptWorkingHead, type WorkingHead } from "./draft-head.js";
import { hasUnsyncedReview } from "./draft-identity.js";
import { articleReviewAnchor, type ReviewComment } from "@xpotato/editor-core/annotations";

const a = "a".repeat(40);
const b = "b".repeat(40);

function fixture() {
  const initial = createLocalDraft();
  const source = updateDraft(initial.source, { title: "保存済みの原稿" }, "本文");
  const annotation: ReviewComment = {
    id: crypto.randomUUID(),
    contentId: parseDraft(source).data.id,
    anchor: articleReviewAnchor(),
    instruction: "添削を保全する",
    createdAt: "2026-11-29",
    status: "open",
  };
  const local = {
    ...initial,
    workingBranch: "content/test",
    source,
    baseSource: source,
    baseCommit: a,
    syncedSource: source,
    syncedCommit: a,
    annotations: [annotation],
    syncedAnnotations: [],
    remoteDraftId: crypto.randomUUID(),
    remoteRevision: 4,
    reviewRevision: 3,
  };
  const incoming: WorkingHead = {
    head: { branch: local.workingBranch, commit: b },
    source,
    manifest: { contractVersion: 1, categories: {}, tags: [], modules: [] },
  };
  return { local, incoming, source };
}

describe("working branch revision recovery", () => {
  it("updates a stale SHA without dropping unsynchronized review or media identity", () => {
    const { local, incoming } = fixture();
    const next = acceptWorkingHead(local, local, incoming);
    expect(next).toMatchObject({
      id: local.id,
      source: local.source,
      baseCommit: b,
      syncedCommit: b,
      syncedSource: local.source,
      annotations: local.annotations,
      syncedAnnotations: [],
      remoteDraftId: local.remoteDraftId,
      remoteRevision: 4,
      reviewRevision: 3,
    });
    expect(hasUnsyncedReview(next)).toBe(true);
    expect(acceptWorkingHead(next, local, incoming)).toBe(next);
  });

  it("keeps local edits when only the branch revision changed", () => {
    const { local, incoming } = fixture();
    const edited = { ...local, source: updateDraft(local.source, { title: "未保存" }) };
    const next = acceptWorkingHead(edited, local, incoming);
    expect(next.source).toBe(edited.source);
    expect(next.baseCommit).toBe(b);
    expect(next.syncedSource).toBe(local.source);
  });

  it("adopts remote text only when there are no competing local edits", () => {
    const { local, incoming } = fixture();
    const remote = updateDraft(local.source, { title: "Git側で変更" });
    const changed = { ...incoming, source: remote };
    expect(acceptWorkingHead(local, local, changed)).toMatchObject({
      source: remote,
      baseSource: remote,
      syncedSource: remote,
      annotations: local.annotations,
    });
    const edited = { ...local, source: updateDraft(local.source, { title: "端末側で変更" }) };
    expect(() => acceptWorkingHead(edited, local, changed)).toThrow("GIT_CONTENT_CONFLICT");
    expect(acceptWorkingHead({ ...local, source: remote }, local, changed).syncedCommit).toBe(b);
  });

  it("rejects deletion, a different ContentId, and a switched draft", () => {
    const { local, incoming } = fixture();
    const { source: _source, ...missing } = incoming;
    expect(() => acceptWorkingHead(local, local, missing)).toThrow("GIT_SOURCE_IDENTITY_CHANGED");
    expect(() =>
      acceptWorkingHead(local, local, { ...incoming, source: createLocalDraft().source }),
    ).toThrow("GIT_SOURCE_IDENTITY_CHANGED");
    expect(() => acceptWorkingHead({ ...local, id: crypto.randomUUID() }, local, incoming)).toThrow(
      "GIT_DRAFT_CHANGED",
    );
  });

  it("preserves an unsaved new article when its branch advances without the document", () => {
    const { local, incoming } = fixture();
    const {
      baseSource: _baseSource,
      syncedSource: _syncedSource,
      syncedCommit: _syncedCommit,
      ...unsaved
    } = local;
    const { source: _source, ...missing } = incoming;
    const next = acceptWorkingHead(unsaved, unsaved, missing);
    expect(next.source).toBe(local.source);
    expect(next.baseCommit).toBe(b);
    expect(next.syncedCommit).toBeUndefined();
  });
});
