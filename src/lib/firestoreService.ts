import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AuditLogEntry,
  EvaluatedQuestion,
  EvaluationRecord,
  OmrTemplate,
  UserProfile,
} from '../shared/types';

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof (ts as Timestamp)?.toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  if (typeof (ts as any)?.seconds === 'number') {
    return (ts as any).seconds * 1000;
  }
  return 0;
}

export function formatFirestoreDate(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  data: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
  email: string,
  isNew: boolean
): Promise<void> {
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  try {
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);
    if (isNew) {
      batch.set(userRef, {
        uid,
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    }
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    batch.set(privateRef, {
      uid,
      email,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} & ${privatePath}`);
  }
}

export async function createEvaluationRecord(
  uid: string,
  evalId: string,
  payload: Omit<EvaluationRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  monthKey: string,
  subjectiveUsed: number,
  omrUsed: number
): Promise<EvaluationRecord> {
  const path = `evaluations/${evalId}`;
  const periodId = `${uid}_${monthKey}`;
  try {
    const batch = writeBatch(db);
    const evalRef = doc(db, 'evaluations', evalId);
    const record: Record<string, unknown> = {
      ...payload,
      id: evalId,
      userId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(evalRef, record);

    const periodRef = doc(db, 'usagePeriods', periodId);
    batch.set(periodRef, {
      userId: uid,
      monthKey,
      subjectiveUsed,
      omrUsed,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      ...payload,
      id: evalId,
      userId: uid,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listUserEvaluations(uid: string): Promise<EvaluationRecord[]> {
  const path = 'evaluations';
  try {
    const q = query(collection(db, path), where('userId', '==', uid));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as EvaluationRecord);
    return items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getEvaluationById(id: string): Promise<EvaluationRecord | null> {
  const path = `evaluations/${id}`;
  try {
    const snap = await getDoc(doc(db, 'evaluations', id));
    if (!snap.exists()) return null;
    return snap.data() as EvaluationRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteEvaluationRecord(id: string): Promise<void> {
  const path = `evaluations/${id}`;
  try {
    await deleteDoc(doc(db, 'evaluations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function overrideEvaluationQuestionMarks(
  evaluation: EvaluationRecord,
  questionIndex: number,
  newMarks: number,
  reason: string
): Promise<EvaluationRecord> {
  const path = `evaluations/${evaluation.id}`;
  const updatedQuestions: EvaluatedQuestion[] = evaluation.questions.map((q, idx) => {
    if (idx !== questionIndex) return q;
    const bounded = Math.max(0, Math.min(q.maxMarks, Math.round(newMarks * 4) / 4));
    const status =
      bounded >= q.maxMarks
        ? 'correct'
        : bounded === 0
        ? q.status === 'skipped'
          ? 'skipped'
          : 'incorrect'
        : 'partial';
    return {
      ...q,
      marksAwarded: bounded,
      status,
      needsReview: false,
      manualOverride: true,
    };
  });

  const targetQ = evaluation.questions[questionIndex];
  const obtainedMarks = Math.min(
    evaluation.maxMarks,
    Math.round(updatedQuestions.reduce((sum, q) => sum + q.marksAwarded, 0) * 100) / 100
  );
  const percentage =
    evaluation.maxMarks > 0 ? Math.round((obtainedMarks / evaluation.maxMarks) * 1000) / 10 : 0;
  const correctCount = updatedQuestions.filter((q) => q.status === 'correct').length;
  const partialCount = updatedQuestions.filter((q) => q.status === 'partial').length;
  const incorrectCount = updatedQuestions.filter((q) => q.status === 'incorrect').length;
  const skippedCount = updatedQuestions.filter((q) => q.status === 'skipped').length;
  const flaggedCount = updatedQuestions.filter((q) => q.needsReview).length;
  const status = flaggedCount > 0 ? 'needs_review' : 'completed';

  try {
    const batch = writeBatch(db);
    const evalRef = doc(db, 'evaluations', evaluation.id);
    batch.update(evalRef, {
      questions: updatedQuestions,
      obtainedMarks,
      percentage,
      status,
      flaggedCount,
      correctCount,
      partialCount,
      incorrectCount,
      skippedCount,
      updatedAt: serverTimestamp(),
    });

    const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const logRef = doc(db, 'evaluations', evaluation.id, 'auditLogs', logId);
    batch.set(logRef, {
      userId: evaluation.userId,
      evaluationId: evaluation.id,
      questionNumber: targetQ.questionNumber,
      previousMarks: targetQ.marksAwarded,
      newMarks: updatedQuestions[questionIndex].marksAwarded,
      reason: reason.trim().slice(0, 500) || 'Manual educator mark adjustment',
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      ...evaluation,
      questions: updatedQuestions,
      obtainedMarks,
      percentage,
      status,
      flaggedCount,
      correctCount,
      partialCount,
      incorrectCount,
      skippedCount,
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listEvaluationAuditLogs(evalId: string, uid: string): Promise<AuditLogEntry[]> {
  const path = `evaluations/${evalId}/auditLogs`;
  try {
    const q = query(collection(db, 'evaluations', evalId, 'auditLogs'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as AuditLogEntry) }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createOmrTemplate(
  uid: string,
  template: Omit<OmrTemplate, 'id' | 'userId' | 'createdAt'>
): Promise<OmrTemplate> {
  const id = `omr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `omrTemplates/${id}`;
  try {
    await setDoc(doc(db, 'omrTemplates', id), {
      ...template,
      id,
      userId: uid,
      createdAt: serverTimestamp(),
    });
    return {
      ...template,
      id,
      userId: uid,
      createdAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listOmrTemplates(uid: string): Promise<OmrTemplate[]> {
  const path = 'omrTemplates';
  try {
    const q = query(collection(db, path), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as OmrTemplate)
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteOmrTemplate(id: string): Promise<void> {
  const path = `omrTemplates/${id}`;
  try {
    await deleteDoc(doc(db, 'omrTemplates', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getFirestoreUsagePeriod(
  uid: string,
  monthKey: string
): Promise<{ subjectiveUsed: number; omrUsed: number }> {
  const periodId = `${uid}_${monthKey}`;
  try {
    const snap = await getDoc(doc(db, 'usagePeriods', periodId));
    if (!snap.exists()) return { subjectiveUsed: 0, omrUsed: 0 };
    const d = snap.data() as { subjectiveUsed?: number; omrUsed?: number };
    return {
      subjectiveUsed: Number(d.subjectiveUsed ?? 0),
      omrUsed: Number(d.omrUsed ?? 0),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usagePeriods/${periodId}`);
  }
}
