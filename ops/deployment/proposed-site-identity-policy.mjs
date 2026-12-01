// Review draft: not wired to any workflow or external client.
// This checks identity and dispatch metadata only; keep existing environment,
// owner recovery/authorization, and GitHub protected-environment checks.
// Do not wire until provenance producers and consumers ship the same compatible
// migration release, including successful readback of existing evidence.
// Call with trusted GitHub Actions context only, never request input, headers,
// transition configuration, secrets, or workflow_dispatch inputs.
const REPOSITORY_ID = "1179212752";
const ACTOR_ID = "190472511";
const ACTOR_LOGIN = "Xpotato1024";
export const LEGACY_ARTIFACT_NAMESPACE = "Xpotato1024/xpotato-site";
const DESTINATION_SLUG = "xpotato-site/xpotato-site";
const DESTINATION_OWNER_ID = "362107190";

const deny = (reason) => Object.freeze({ allowed: false, reason });

function exactDecimalId(value, expected) {
  return (
    value === expected ||
    (typeof value === "number" && Number.isSafeInteger(value) && String(value) === expected)
  );
}

export function assessTrustedSiteDispatch(context) {
  if (!context || typeof context !== "object" || Array.isArray(context)) return deny("context");
  if (!exactDecimalId(context.repository_id, REPOSITORY_ID)) return deny("repository-id");
  if (context.repository !== LEGACY_ARTIFACT_NAMESPACE && context.repository !== DESTINATION_SLUG) {
    return deny("repository-slug");
  }
  const expectedOwnerId =
    context.repository === LEGACY_ARTIFACT_NAMESPACE ? ACTOR_ID : DESTINATION_OWNER_ID;
  if (!exactDecimalId(context.repository_owner_id, expectedOwnerId))
    return deny("repository-owner-id");
  if (
    !exactDecimalId(context.actor_id, ACTOR_ID) ||
    context.actor !== ACTOR_LOGIN ||
    context.triggering_actor !== ACTOR_LOGIN
  ) {
    return deny("actor");
  }
  if (
    context.event_name !== "workflow_dispatch" ||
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
