// Basic profanity word list - covers common slurs and offensive terms
const PROFANITY_LIST = [
  "fuck", "shit", "ass", "bitch", "damn", "dick", "pussy", "cock",
  "cunt", "bastard", "slut", "whore", "nigger", "nigga", "faggot",
  "retard", "kill yourself", "kys",
];

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const patterns = PROFANITY_LIST.map(
  (word) => new RegExp(`\\b${escapeRegex(word)}\\b`, "gi")
);

export const containsProfanity = (text: string): boolean => {
  return patterns.some((p) => p.test(text));
};

export const sanitizeMessage = (text: string): string => {
  let result = text;
  for (const word of PROFANITY_LIST) {
    const regex = new RegExp(`\\b${escapeRegex(word)}\\b`, "gi");
    result = result.replace(regex, (match) => match[0] + "*".repeat(match.length - 1));
  }
  return result;
};
