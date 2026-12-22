import { describe, expect, it } from 'vitest';
import {
  can,
  type CertificateAction,
  type CertificatePolicyResource,
  type CertificatePolicyUser,
} from '../../../src/modules/certificates/application/policy';

const learner: CertificatePolicyUser = { userId: 'learner-a', certificateAdmin: false };
const otherLearner: CertificatePolicyUser = { userId: 'learner-b', certificateAdmin: false };
const certificateAdmin: CertificatePolicyUser = { userId: 'admin-a', certificateAdmin: true };
const owned: CertificatePolicyResource = { ownerUserId: learner.userId };
const foreignOwned: CertificatePolicyResource = { ownerUserId: otherLearner.userId };

describe('certificate authorization policy', () => {
  it('requires an authenticated principal for learner actions', () => {
    for (const action of [
      'issue',
      'list',
      'download',
      'withdraw_public_name',
      'revoke',
    ] satisfies CertificateAction[]) {
      expect(can(null, action, owned)).toBe(false);
    }
  });

  it('allows learners to issue or list only in their own session scope', () => {
    expect(can(learner, 'issue', {})).toBe(true);
    expect(can(learner, 'list', {})).toBe(true);
    expect(can(learner, 'issue', owned)).toBe(true);
    expect(can(learner, 'list', foreignOwned)).toBe(false);
  });

  it('restricts certificate downloads and consent withdrawal to the owner', () => {
    expect(can(learner, 'download', owned)).toBe(true);
    expect(can(learner, 'withdraw_public_name', owned)).toBe(true);
    expect(can(learner, 'download', foreignOwned)).toBe(false);
    expect(can(learner, 'withdraw_public_name', foreignOwned)).toBe(false);
  });

  it('allows revocation only for a granted certificate administrator and a concrete certificate', () => {
    expect(can(certificateAdmin, 'revoke', foreignOwned)).toBe(true);
    expect(can(learner, 'revoke', owned)).toBe(false);
    expect(can(certificateAdmin, 'revoke', {})).toBe(false);
  });

  it('does not treat a truthy but non-boolean client role value as an administrator grant', () => {
    const forged = { userId: learner.userId, certificateAdmin: 'admin' } as unknown as CertificatePolicyUser;
    expect(can(forged, 'revoke', foreignOwned)).toBe(false);
  });

  it('fails closed for unsupported runtime actions', () => {
    expect(can(certificateAdmin, 'impersonate' as CertificateAction, foreignOwned)).toBe(false);
  });
});
