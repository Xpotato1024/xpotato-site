import test from "node:test";
import assert from "node:assert/strict";
import {
  assessTrustedSiteDispatch,
  isTrustedLegacySiteRunner,
  LEGACY_ARTIFACT_NAMESPACE,
} from "./proposed-site-identity-policy.mjs";

const nominal = Object.freeze({
  repository_id: "1179212752",
  repository: "Xpotato1024/xpotato-site",
  repository_owner_id: "190472511",
  actor_id: "190472511",
  actor: "Xpotato1024",
  triggering_actor: "Xpotato1024",
  event_name: "workflow_dispatch",
  ref: "refs/heads/main",
  run_attempt: 1,
});
const newSlug = "xpotato-site/xpotato-site";

test("same stable ID accepts old and new canonical slugs; legacy lineage stays immutable", () => {
  for (const repository of [nominal.repository, newSlug]) {
    const repository_owner_id = repository === newSlug ? "362107190" : "190472511";
    assert.deepEqual(assessTrustedSiteDispatch({ ...nominal, repository, repository_owner_id }), {
      allowed: true,
      liveRepository: repository,
      legacyArtifactNamespace: "Xpotato1024/xpotato-site",
    });
  }
  assert.equal(LEGACY_ARTIFACT_NAMESPACE, "Xpotato1024/xpotato-site");
});

test("accepts exact Actions numeric or canonical string fields; rejects loose coercion", () => {
  assert.equal(
    assessTrustedSiteDispatch({
      ...nominal,
      repository_id: 1179212752,
      actor_id: 190472511,
      run_attempt: "1",
    }).allowed,
    true,
  );
  for (const repository_id of [
    "01179212752",
    "1179212752 ",
    0,
    null,
    undefined,
    {},
    ["1179212752"],
  ]) {
    assert.equal(assessTrustedSiteDispatch({ ...nominal, repository_id }).reason, "repository-id");
  }
});

test("matching destination slug alone does not authorize another repository", () => {
  assert.equal(
    assessTrustedSiteDispatch({ ...nominal, repository: newSlug, repository_id: 1179212753 })
      .reason,
    "repository-id",
  );
});

test("same repository ID under an unplanned owner/slug fails closed", () => {
  assert.equal(
    assessTrustedSiteDispatch({ ...nominal, repository: "another/xpotato-site" }).reason,
    "repository-slug",
  );
});

test("canonical slug and owner ID must match exactly in each phase", () => {
  for (const changed of [
    { repository: newSlug },
    { repository_owner_id: "362107190" },
    { repository: newSlug, repository_owner_id: "900" },
    { repository_owner_id: undefined },
  ])
    assert.equal(
      assessTrustedSiteDispatch({ ...nominal, ...changed }).reason,
      "repository-owner-id",
    );
});

test("numeric actor ID does not bypass exact actor / triggering-actor restrictions", () => {
  for (const changed of [
    { actor_id: "7" },
    { actor_id: undefined },
    { actor: "xpotato1024" },
    { actor: "xpotato-site" },
    { triggering_actor: "other-user" },
    { triggering_actor: undefined },
  ])
    assert.equal(assessTrustedSiteDispatch({ ...nominal, ...changed }).reason, "actor");
});

test("maintains exact dispatch, main, and first-attempt restrictions", () => {
  for (const changed of [
    { event_name: "push" },
    { ref: "refs/tags/main" },
    { ref: "refs/heads/topic" },
    { run_attempt: 2 },
    { run_attempt: "01" },
    { run_attempt: true },
    { run_attempt: undefined },
  ])
    assert.equal(assessTrustedSiteDispatch({ ...nominal, ...changed }).reason, "dispatch");
});

test("missing context fails closed and unrelated caller-selected target is ignored", () => {
  assert.deepEqual(assessTrustedSiteDispatch(undefined), { allowed: false, reason: "context" });
  assert.equal(
    assessTrustedSiteDispatch({ ...nominal, targetRepository: "arbitrary/repo" }).liveRepository,
    nominal.repository,
  );
});

test("production cutover is still closed even with an approved target identity", () => {
  const env = {
    GITHUB_REPOSITORY_ID: "1179212752",
    GITHUB_REPOSITORY_OWNER_ID: "190472511",
    GITHUB_REPOSITORY: "Xpotato1024/xpotato-site",
    GITHUB_ACTOR_ID: "190472511",
    GITHUB_ACTOR: "Xpotato1024",
    GITHUB_TRIGGERING_ACTOR: "Xpotato1024",
    GITHUB_EVENT_NAME: "schedule",
    GITHUB_REF: "refs/heads/main",
    GITHUB_RUN_ATTEMPT: "1",
  };
  assert.equal(isTrustedLegacySiteRunner(env, "schedule"), true);
  assert.equal(isTrustedLegacySiteRunner(env, "workflow_dispatch"), false);
  assert.equal(
    isTrustedLegacySiteRunner(
      { ...env, GITHUB_REPOSITORY: newSlug, GITHUB_REPOSITORY_OWNER_ID: "362107190" },
      "schedule",
    ),
    false,
  );
  assert.equal(
    isTrustedLegacySiteRunner({ ...env, GITHUB_REPOSITORY_ID: "1179212753" }, "schedule"),
    false,
  );
  assert.equal(
    isTrustedLegacySiteRunner({ ...env, GITHUB_ACTOR_ID: undefined }, "schedule"),
    false,
  );
});
