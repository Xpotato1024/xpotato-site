interface ApprovedSiteCheckout {
  readonly repository: string;
  readonly repositoryId: string;
  readonly ownerId: string;
}

export const APPROVED_SITE_CHECKOUTS: Readonly<
  Record<"legacy" | "organization", ApprovedSiteCheckout>
>;

export function resolveApprovedSiteCheckout(observed: {
  repository?: unknown;
  repositoryId?: unknown;
  ownerId?: unknown;
}): ApprovedSiteCheckout | null;
