/**
 * Firestore Security Rules Specification Verification Tests
 * Documents expected PERMISSION_DENIED outcomes for the 12 adversarial payloads.
 */
export interface SecurityTestCase {
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const SECURITY_TEST_CASES: SecurityTestCase[] = [
  { name: 'Identity spoofing on evaluation create', path: '/evaluations/eval_1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Ghost field injection on user profile', path: '/users/u1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write blocked', path: '/evaluations/eval_2', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII read blocked', path: '/users/u2/private/info', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped list query on evaluations blocked', path: '/evaluations', operation: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized document ID rejected', path: '/evaluations/' + 'a'.repeat(200), operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Score inflation above maxMarks rejected', path: '/evaluations/eval_3', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable userId/createdAt mutation rejected', path: '/evaluations/eval_3', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user audit log creation blocked', path: '/evaluations/eval_u2/auditLogs/log_1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Audit log modification/deletion blocked', path: '/evaluations/eval_u1/auditLogs/log_1', operation: 'delete', expected: 'PERMISSION_DENIED' },
  { name: 'Usage quota decrement rejected', path: '/usagePeriods/u1_2026-12', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'OMR template out-of-bounds questionCount rejected', path: '/omrTemplates/tpl_1', operation: 'create', expected: 'PERMISSION_DENIED' }
];
