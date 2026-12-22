export type CertificateAction = 'issue' | 'list' | 'download' | 'withdraw_public_name' | 'revoke';

/**
 * A policy principal is assembled server-side from the authenticated session and, for
 * administrators, the certificates-owned grant lookup. Never construct it from request data.
 */
export type CertificatePolicyUser = {
  userId: string;
  certificateAdmin: boolean;
};

export type CertificatePolicyResource = {
  ownerUserId?: string;
};

export function can(
  user: CertificatePolicyUser | null,
  action: CertificateAction,
  resource: CertificatePolicyResource,
): boolean {
  if (!user || typeof user.userId !== 'string' || user.userId.length === 0) return false;

  switch (action) {
    case 'issue':
    case 'list':
      return resource.ownerUserId === undefined || resource.ownerUserId === user.userId;
    case 'download':
    case 'withdraw_public_name':
      return resource.ownerUserId === user.userId;
    case 'revoke':
      return (
        user.certificateAdmin === true && typeof resource.ownerUserId === 'string' && resource.ownerUserId.length > 0
      );
    default:
      return false;
  }
}
