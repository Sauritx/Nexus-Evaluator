# Nexus Evaluator — Firestore Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read or written by the authenticated verified user whose `request.auth.uid == userId`.
2. PII (`email`) is strictly isolated in `/users/{userId}/private/info` and never stored on `/users/{userId}`.
3. Every `Evaluation` document at `/evaluations/{evaluationId}` must belong to `request.auth.uid`, enforce `0 <= obtainedMarks <= maxMarks`, and cap `questions.size() <= 150`.
4. Manual mark overrides on an `Evaluation` are restricted to specific fields (`questions`, `obtainedMarks`, `percentage`, `status`, `flaggedCount`, `correctCount`, `partialCount`, `incorrectCount`, `skippedCount`, `updatedAt`) and must be paired atomically with an `EvaluationAuditLog` entry via `existsAfter` or verified parent ownership via `get()`.
5. Every `EvaluationAuditLog` at `/evaluations/{evaluationId}/auditLogs/{logId}` requires parent `/evaluations/{evaluationId}` to exist and belong to `request.auth.uid`, and is immutable once created.
6. Every `OmrTemplate` at `/omrTemplates/{templateId}` must belong to `request.auth.uid`, enforce `5 <= questionCount <= 100`, `4 <= optionsPerQuestion <= 5`, and `answerKey.size() == questionCount`.
7. `UsagePeriod` documents at `/usagePeriods/{periodId}` must match `{userId}_{monthKey}`, belong to `request.auth.uid`, and never allow `subjectiveUsed` or `omrUsed` to decrease or exceed configured monthly limits.

## 2. Adversarial Payloads (Dirty Dozen)
1. **Identity Spoofing on Evaluation Create**: Authenticated user A submits `userId: "user_B"` -> Rejected (`PERMISSION_DENIED`).
2. **Ghost / Shadow Field Injection**: User submits `isAdmin: true` or `freeCredits: 999` on `/users/{userId}` -> Rejected by `keys().hasOnly(...)`.
3. **Unverified Email Write**: User with `email_verified: false` attempts to create `/evaluations/{id}` -> Rejected by `isVerifiedUser()`.
4. **PII Leakage Read**: User A attempts `get` on `/users/{userB}/private/info` -> Rejected (`PERMISSION_DENIED`).
5. **Blanket List Scraping**: User queries `/evaluations` without `where('userId', '==', uid)` -> Rejected by `allow list: if isVerifiedUser() && resource.data.userId == request.auth.uid`.
6. **ID Poisoning**: User attempts write to `/evaluations/` with 2KB document ID -> Rejected by `isValidId(evaluationId)`.
7. **Score Inflation**: User submits `obtainedMarks: 150` when `maxMarks: 100` -> Rejected by `obtainedMarks <= maxMarks`.
8. **Immutable Field Tampering**: User updates `createdAt` or `userId` on existing evaluation -> Rejected by immutability checks.
9. **Audit Log Forgery**: User A writes audit log under User B's evaluation -> Rejected by Master Gate `get()` on parent evaluation.
10. **Audit Log Deletion/Mutation**: User attempts to update or delete an existing `auditLogs` entry -> Rejected (`allow update, delete: if false`).
11. **Usage Counter Reset**: User attempts to decrement `subjectiveUsed` from `5` to `0` -> Rejected by `incoming().subjectiveUsed >= existing().subjectiveUsed`.
12. **OMR Bounds Poisoning**: User creates template with `questionCount: 5000` or `answerKey` of non-strings -> Rejected by bounds and array checks.
