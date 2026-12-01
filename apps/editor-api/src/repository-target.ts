import type { Environment } from "./types.js";

function githubId(value: string | undefined): value is string {
  return value !== undefined && /^[1-9][0-9]*$/u.test(value) && Number.isSafeInteger(Number(value));
}

/** Trusted Worker configuration, never selected by the browser or a webhook. */
export function repositoryTarget(env: Environment) {
  const repository = env.EDITOR_REPOSITORY;
  const repositoryId = env.EDITOR_REPOSITORY_ID;
  const accountId = env.EDITOR_INSTALLATION_ACCOUNT_ID;
  if (
    !repository ||
    !/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/u.test(repository) ||
    repository.endsWith("/.") ||
    repository.endsWith("/..") ||
    !githubId(repositoryId) ||
    !githubId(accountId) ||
    !githubId(env.OWNER_GITHUB_ID)
  ) {
    return null;
  }
  return { repository, repositoryId, accountId };
}

export function matchesRepository(
  value: { id?: unknown; full_name?: unknown; owner?: unknown } | undefined,
  target: NonNullable<ReturnType<typeof repositoryTarget>>,
) {
  if (!value || typeof value.owner !== "object" || value.owner === null) return false;
  return (
    value.id === Number(target.repositoryId) &&
    value.full_name === target.repository &&
    (value.owner as { id?: unknown }).id === Number(target.accountId)
  );
}
