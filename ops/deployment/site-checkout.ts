import { execFileSync } from "node:child_process";
import { APPROVED_SITE_CHECKOUTS } from "./proposed-site-identity-policy.mjs";

export function readApprovedSiteCheckout(root: string) {
  const remote = execFileSync("git", ["remote", "get-url", "origin"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
    .trim()
    .replace(/\.git$/u, "");
  const approved = Object.values(APPROVED_SITE_CHECKOUTS).find(({ repository }) =>
    ["https://github.com/" + repository, "git@github.com:" + repository].includes(remote),
  );
  if (!approved) throw Error("REPOSITORY_IDENTITY_MISMATCH");
  // A local remote is a selector, not proof of live identity.
  return approved;
}
