import assert from 'node:assert/strict';
import { scoreOmrDeterministically } from './omrEngine.ts';

// Deterministic OMR Scoring & Ambiguity Tests
const result = scoreOmrDeterministically(
  [
    { questionNumber: 1, selectedOption: 'A', status: 'marked', confidence: 0.95 },
    { questionNumber: 2, selectedOption: 'C', status: 'marked', confidence: 0.92 },
    { questionNumber: 3, selectedOption: 'NONE', status: 'unmarked', confidence: 0.98 },
    {
      questionNumber: 4,
      selectedOption: 'MULTIPLE',
      status: 'ambiguous',
      confidence: 0.35,
      reason: 'Multiple bubbles marked (A, C).',
    },
  ],
  {
    answerKey: ['A', 'B', 'C', 'D'],
    marksPerCorrect: 4,
    negativeMarking: 1,
  }
);

assert.equal(result.maxMarks, 16);
assert.equal(result.obtainedMarks, 3); // +4 for Q1, -1 for Q2, 0 for Q3 & Q4
assert.equal(result.correctCount, 1);
assert.equal(result.incorrectCount, 1);
assert.equal(result.skippedCount, 1);
assert.equal(result.flaggedCount, 1);
assert.equal(result.status, 'needs_review');
assert.equal(result.questions[3].needsReview, true);

console.log('OMR deterministic scoring tests passed.');
