// Staged identity policy: only the legacy runner phase is wired in this draft.
// This checks identity and dispatch metadata only; keep existing environment,
// owner recovery/authorization, and GitHub protected-environment checks.
// Do not enable the destination until provenance producers and consumers ship the same compatible
// migration release, including successful readback of existing evidence.
// Call with trusted GitHub Actions context only, never request input, headers,
// transition configuration, secrets, or workflow_dispatch inputs.
const REPOSITORY_ID = "1179212752";
const ACTOR_ID = "190472511";
const ACTOR_LOGIN = "Xpotato1024";
export const LEGACY_ARTIFACT_NAMESPACE = "Xpotato1024/xpotato-site";
const DESTINATION_SLUG = "xpotato-site/xpotato-site";
const DESTINATION_OWNER_ID = "362107190";
export const APPROVED_SITE_CHECKOUTS = Object.freeze({
  legacy: Object.freeze({
    repository: LEGACY_ARTIFACT_NAMESPACE,
    repositoryId: REPOSITORY_ID,
    ownerId: ACTOR_ID,
  }),
  organization: Object.freeze({
    repository: DESTINATION_SLUG,
    repositoryId: REPOSITORY_ID,
    ownerId: DESTINATION_OWNER_ID,
  }),
});

const deny = (reason) => Object.freeze({ allowed: false, reason });

function exactDecimalId(value, expected) {
  return (
    value === expected ||
    (typeof value === "number" && Number.isSafeInteger(value) && String(value) === expected)
  );
}

// Only use observed identity from a trusted provider response or runner context.
// A successful match does not itself authorize a deployment or CMS mutation.
export function resolveApprovedSiteCheckout({ repository, repositoryId, ownerId } = {}) {
  for (const approved of Object.values(APPROVED_SITE_CHECKOUTS)) {
    if (
      repository === approved.repository &&
      exactDecimalId(repositoryId, approved.repositoryId) &&
      exactDecimalId(ownerId, approved.ownerId)
    )
      return approved;
  }
  return null;
}

export function assessTrustedSiteDispatch(context) {
  return assessTrustedSiteRun(context, "workflow_dispatch");
}

function assessTrustedSiteRun(context, event) {
  if (!context || typeof context !== "object" || Array.isArray(context)) return deny("context");
  if (!exactDecimalId(context.repository_id, REPOSITORY_ID)) return deny("repository-id");
  if (context.repository !== LEGACY_ARTIFACT_NAMESPACE && context.repository !== DESTINATION_SLUG) {
    return deny("repository-slug");
  }
  if (
    !resolveApprovedSiteCheckout({
      repository: context.repository,
      repositoryId: context.repository_id,
      ownerId: context.repository_owner_id,
    })
  )
    return deny("repository-owner-id");
  if (
    !exactDecimalId(context.actor_id, ACTOR_ID) ||
    context.actor !== ACTOR_LOGIN ||
    context.triggering_actor !== ACTOR_LOGIN
  ) {
    return deny("actor");
  }
  if (
    context.event_name !== event ||
    context.ref !== "refs/heads/main" ||
    !exactDecimalId(context.run_attempt, "1")
  ) {
    return deny("dispatch");
  }
  return Object.freeze({
    allowed: true,
    liveRepository: context.repository,
    legacyArtifactNamespace: LEGACY_ARTIFACT_NAMESPACE,
  });
}

// Match the numeric workflow job guard, but do not activate the destination:
// old release and monitor proofs are not yet consumable there. Never infer
// authorization from a caller-provided target or a secret/variable override.
export function isTrustedLegacySiteRunner(env, event) {
  if (!env || (event !== "workflow_dispatch" && event !== "schedule")) return false;
  const result = assessTrustedSiteRun(
    {
      repository_id: env.GITHUB_REPOSITORY_ID,
      repository_owner_id: env.GITHUB_REPOSITORY_OWNER_ID,
      repository: env.GITHUB_REPOSITORY,
      actor_id: env.GITHUB_ACTOR_ID,
      actor: env.GITHUB_ACTOR,
      triggering_actor: env.GITHUB_TRIGGERING_ACTOR,
      event_name: env.GITHUB_EVENT_NAME,
      ref: env.GITHUB_REF,
      run_attempt: env.GITHUB_RUN_ATTEMPT,
    },
    event,
  );
  return result.allowed && result.liveRepository === LEGACY_ARTIFACT_NAMESPACE;
}
