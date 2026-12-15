import { romanizeUrdu } from './urdu-script'

// Checked in code before the AI, so it works even when the AI is down.
// It is better to warn once too often than to miss a real emergency.
const EMERGENCY = [
  /\b(severe|bad|crushing|strong|sudden|terrible|intense)\b.{0,20}\bchest\b/,
  /\bchest\b.{0,15}\b(pain|pains|tight|tightness|pressure|hurts?)\b/,
  /\b(can'?t|cannot|can not|unable to|not able to|hard to|difficult to|struggling to|trouble|difficulty)\b.{0,12}\bbreath/,
  /\bnot breathing\b|\bchok(ing|ed)\b|\bshort(ness)? of breath\b/,
  /\b(heart attack|stroke|seizure|unconscious|passed out|collapsed|overdose|poison(ed|ing)?)\b/,
  /\b(heavy|severe|uncontrolled|won'?t stop|can'?t stop)\b.{0,12}\bbleeding\b|\bbleeding\b.{0,20}\b(heavily|badly|won'?t stop)\b/,
  /\b(suicid\w*|kill myself|end my life|khudkushi)\b/,
  // Roman Urdu
  /\b(seene|seenay|sine|chaati|chati)\b.{0,15}\bdard\b/,
  /\bsaa?ns\b.{0,20}\b(nahi|nahin|nai|mushkil|ruk|band|takleef)\b/,
  /\b(behosh|bohat khoon|khoon nahi ruk|dil ka daura|zeher)\b/,
]

export function isEmergency(text: string): boolean {
  const t = romanizeUrdu(text).toLowerCase().replace(/[’‘`]/g, "'")
  return EMERGENCY.some((pattern) => pattern.test(t))
}
