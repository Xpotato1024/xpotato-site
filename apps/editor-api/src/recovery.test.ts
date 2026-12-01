import { describe, it, expect } from "vitest";
import { MemoryBucket } from "./test-bucket.js";
import { DraftStore, assetKey, type AssetRecord } from "./state.js";
import { createDraftRecord, editDraftState, collectDraftMedia } from "./media.js";
import { limitedRequestBytes } from "./request-body.js";
import { acceptGitHubActivity } from "./webhook.js";
import type { Environment } from "./types.js";
import { draftPath } from "@xpotato/editor-core/draft";
const id = "11111111-1111-4111-8111-111111111111",
  contentId = "22222222-2222-4222-8222-222222222222",
  assetId = "33333333-3333-4333-8333-333333333333";
const now = Date.parse("2026-11-17T00:00:00Z"),
  old = new Date(now - 40 * 86400000).toISOString();
async function setup() {
  const bucket = new MemoryBucket(),
    store = new DraftStore(bucket, () => now);
  await createDraftRecord(store, {
    id,
    contentId,
    branch: "content/article",
    commit: "a".repeat(40),
  });
  const asset: AssetRecord = {
    id: assetId,
    key: assetKey(assetId, "a".repeat(64)),
    draftId: id,
    assetId: "figure-one",
    sha256: "a".repeat(64),
    sourceSha256: "a".repeat(64),
    bytes: 3,
    sourceBytes: 3,
    mime: "image/png",
    kind: "technical",
    createdAt: old,
    status: "rejected",
    rejectedAt: old,
    transform: "identity-v1",
    sourceRetained: true,
    width: 1,
    height: 1,
    frames: 1,
    durationMs: 0,
  };
  await store.transact((state) => {
    state.assets[assetId] = asset;
    state.usedBytes = 3;
  });
  await bucket.put(asset.key, new Uint8Array([1, 2, 3]));
  return { bucket, store, asset };
}
describe("recovery and remote editing activity", () => {
  it("can restore a rejected image without changing the immutable object", async () => {
    const f = await setup();
    const restored = await editDraftState(f.store, {
      id,
      revision: 1,
      action: "restore-media",
      mediaId: assetId,
    });
    expect(restored.assets["figure-one"]).toBe(assetId);
    expect((await collectDraftMedia(f.store, true)).assetIds).toEqual([]);
    expect(f.bucket.deletions).toEqual([]);
  });
  it("resumes a previously marked deletion and does not double-charge quota", async () => {
    const f = await setup();
    await f.store.transact((s) => {
      s.assets[assetId]!.status = "deleting";
    });
    await f.bucket.delete(f.asset.key);
    await collectDraftMedia(f.store, false);
    expect((await f.store.read()).state.usedBytes).toBe(0);
    await collectDraftMedia(f.store, false);
    expect((await f.store.read()).state.usedBytes).toBe(0);
  });
  it("bounds a JSON/metadata request before buffering all bytes", async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(9));
      },
      cancel() {
        cancelled = true;
      },
    });
    const request = new Request("https://example.test", {
      method: "POST",
      body: stream,
      duplex: "half",
    } as RequestInit);
    await expect(limitedRequestBytes(request, 8)).rejects.toThrow("REQUEST_TOO_LARGE");
    expect(cancelled).toBe(true);
  });
  it("signed Git activity refreshes retention but forged activity does not", async () => {
    const f = await setup(),
      secret = "synthetic-hook-secret";
    const env = {
      DRAFT_MEDIA: f.bucket,
      GITHUB_WEBHOOK_SECRET: secret,
      EDITOR_REPOSITORY: "test/repo",
      EDITOR_REPOSITORY_ID: "1179212752",
      EDITOR_INSTALLATION_ACCOUNT_ID: "10",
      GITHUB_CLIENT_ID: "fixture",
      GITHUB_CLIENT_SECRET: "fixture",
      SESSION_SECRET: "synthetic-test-secret-with-sufficient-length",
      OWNER_GITHUB_ID: "10",
      EDITOR_ORIGIN: "https://example.test",
    } satisfies Environment;
    const body = JSON.stringify({
      ref: "refs/heads/content/article",
      after: "b".repeat(40),
      repository: { id: 1179212752, full_name: "test/repo", owner: { id: 10 } },
      commits: [{ modified: [draftPath(contentId)] }],
    });
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = Buffer.from(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
    ).toString("hex");
    const request = () =>
      new Request("https://example.test/editor-api/github/activity", {
        method: "POST",
        headers: { "X-Hub-Signature-256": "sha256=" + signature, "X-GitHub-Event": "push" },
        body,
      });
    await acceptGitHubActivity(request(), env, now);
    const state = (await f.store.read()).state;
    expect(state.drafts[id]!.commit).toBe("b".repeat(40));
    expect(state.drafts[id]!.revision).toBe(2);
    await acceptGitHubActivity(request(), env, now + 1000);
    expect((await f.store.read()).state.drafts[id]!.revision).toBe(2);
    await expect(
      acceptGitHubActivity(
        new Request("https://example.test", {
          method: "POST",
          headers: { "X-Hub-Signature-256": "sha256=" + "0".repeat(64), "X-GitHub-Event": "push" },
          body,
        }),
        env,
        now,
      ),
    ).rejects.toThrow("WEBHOOK_SIGNATURE_INVALID");
  });
});
