import { parseDraft, type TaxonomySnapshot } from "@xpotato/editor-core/draft";
import type { GitSnapshot } from "@xpotato/editor-core/git";
import { reconcileRegistryChanges } from "@xpotato/editor-core/registry";
import { hasLocalSourceChanges } from "./draft-identity.js";
import type { LocalDraft } from "./storage.js";

export interface WorkingHead {
  head: GitSnapshot;
  source?: string;
  manifest: TaxonomySnapshot;
}

export class WorkingHeadConflict extends Error {
  constructor(readonly kind: "content" | "registry" | "identity") {
    super(
      kind === "identity"
        ? "GIT_SOURCE_IDENTITY_CHANGED"
        : kind === "registry"
          ? "GIT_REGISTRY_CONFLICT"
          : "GIT_CONTENT_CONFLICT",
    );
  }
}

/** Reconcile a pinned revision of the same working branch, never a different article. */
export function acceptWorkingHead(
  draft: LocalDraft,
  expected: LocalDraft,
  incoming: WorkingHead,
): LocalDraft {
  if (
    draft.id !== expected.id ||
    draft.path !== expected.path ||
    draft.workingBranch !== expected.workingBranch ||
    incoming.head.branch !== expected.workingBranch
  ) {
    throw Error("GIT_DRAFT_CHANGED");
  }
  if (draft.baseCommit === incoming.head.commit) return draft;
  if (draft.baseCommit !== expected.baseCommit) throw Error("GIT_DRAFT_CHANGED");

  const base = draft.baseSource ?? draft.syncedSource;
  const remote = incoming.source;
  if (remote === undefined && base !== undefined) {
    throw new WorkingHeadConflict("identity");
  }
  if (remote !== undefined) {
    const parsed = parseDraft(remote).data;
    const identity = parseDraft(base ?? draft.source).data.id;
    if (parsed.id !== identity || (parsed.draft !== true && remote !== base)) {
      throw new WorkingHeadConflict("identity");
    }
    if (
      remote !== base &&
      remote !== draft.source &&
      (base === undefined || hasLocalSourceChanges(draft))
    ) {
      throw new WorkingHeadConflict("content");
    }
  }

  let pending;
  try {
    pending = reconcileRegistryChanges(incoming.manifest, draft.pendingRegistryChanges);
  } catch {
    throw new WorkingHeadConflict("registry");
  }

  // Only replace an unchanged local body. Metadata/annotation/media identity stays local.
  const source =
    remote !== undefined && remote !== base && !hasLocalSourceChanges(draft)
      ? remote
      : draft.source;
  const saved = remote !== undefined && parseDraft(remote).data.draft === true;
  const {
    baseSource: _baseSource,
    syncedCommit: _syncedCommit,
    syncedSource: _syncedSource,
    ...local
  } = draft;
  return {
    ...local,
    source,
    baseCommit: incoming.head.commit,
    ...(remote !== undefined ? { baseSource: remote } : {}),
    ...(saved ? { syncedCommit: incoming.head.commit, syncedSource: remote! } : {}),
    registrySnapshot: incoming.manifest,
    pendingRegistryChanges: pending,
  };
}
