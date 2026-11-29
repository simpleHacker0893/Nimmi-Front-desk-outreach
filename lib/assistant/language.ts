// Which language a question is in, so the reply can match it (patients especially).
// The word list detects Kiswahili; it is never shown. Replies in Kiswahili come from the model.
const SWAHILI =
  /^(je|nini|wapi|lini|gani|vipi|yangu|changu|wangu|zangu|yako|chako|kipimo|vipimo|matokeo|tayari|bado|habari|naomba|nataka|ni|na|ya|kwa|cha|za|leo|jana|sampuli|mgonjwa|wagonjwa|daktari|maabara|malipo|damu|mkojo|iko|kiko|ziko|nini|sasa|tafadhali|asante|\w*chelewa|\w*fika|\w*lipa\w*|\w*kosekana|\w*thibitish\w*)$/i;

export type Lang = "en" | "sw";

export function detectLanguage(text: string): Lang {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const hits = words.filter((w) => SWAHILI.test(w)).length;
  return hits >= 2 && hits / words.length >= 0.3 ? "sw" : "en";
}

/** A translation may reword, never add or change a number (a time, a count, a value). */
export function sameNumbers(source: string, translated: string): boolean {
  const nums = (s: string) => new Set(s.match(/\d+(?:[.:,]\d+)*/g) ?? []);
  const allowed = nums(source);
  return [...nums(translated)].every((n) => allowed.has(n));
}
