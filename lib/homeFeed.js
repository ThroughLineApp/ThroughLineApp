// Home receipt-feed assembly. The signed-out quiz card used to splice in
// after two receipts. Quiz is now an optional card further down the page.

export const OPTIONAL_QUIZ_AFTER = 8;

export function assembleHomeFeedCards(events, { includeOptionalQuiz = false, quizAfter = OPTIONAL_QUIZ_AFTER } = {}) {
  const cards = (Array.isArray(events) ? events : []).filter(Boolean).map((event) => ({
    type: "receipt",
    event,
  }));

  if (!includeOptionalQuiz || cards.length === 0) return cards;

  const index = Math.min(Math.max(0, quizAfter), cards.length);
  // Never interrupt the first two receipts. The optional card sits further down.
  const insertAt = Math.max(index, Math.min(3, cards.length));
  cards.splice(insertAt, 0, { type: "optional_quiz" });
  return cards;
}

export function hasEarlyQuizInterrupt(cards) {
  const list = Array.isArray(cards) ? cards : [];
  return list.slice(0, 3).some((card) => card && (card.type === "quiz_prompt" || card.type === "optional_quiz" || card.type === "quiz_nudge"));
}
