import { z } from "zod";

// Answers for an employer's application form (public issue 153), in an
// application's chat: each is only what goes into the form's field, so what
// the candidate should know about it stays in the reply next to it.

/** ChatMessage.answers */
export const formAnswersSchema = z.array(
  z.object({
    /** The form's question, as the reply names it. */
    question: z.string(),
    answer: z.string().min(1),
    /** What strict mode's fact guard couldn't find in the profile or the posting. */
    unverified: z.array(z.string()).optional(),
  }),
);
export type FormAnswer = z.infer<typeof formAnswersSchema>[number];

/** What the profile doesn't say, left for the user to fill in: "[your notice period]". */
const PLACEHOLDER = /\[[^[\]\n]{2,80}\]/g;

/** The placeholders in an answer, each once. */
export const placeholdersIn = (answer: string): string[] => [...new Set(answer.match(PLACEHOLDER))];

/** An answer in pieces, to show its placeholders apart from the rest. */
export function answerPieces(answer: string): { text: string; placeholder: boolean }[] {
  const pieces: { text: string; placeholder: boolean }[] = [];
  let at = 0;
  for (const match of answer.matchAll(PLACEHOLDER)) {
    if (match.index > at) pieces.push({ text: answer.slice(at, match.index), placeholder: false });
    pieces.push({ text: match[0], placeholder: true });
    at = match.index + match[0].length;
  }
  if (at < answer.length) pieces.push({ text: answer.slice(at), placeholder: false });
  return pieces;
}

/** "143 words · 870 characters", as forms count them. */
export function answerLength(answer: string): string {
  const words = answer.split(/\s+/).filter(Boolean).length;
  return `${words.toLocaleString("en-US")} ${words === 1 ? "word" : "words"} · ${answer.length.toLocaleString("en-US")} characters`;
}

/** A reply with its answers as one text, for the conversation the next request goes along with. */
export const withFormAnswers = (reply: string, answers: readonly FormAnswer[] | null): string =>
  [reply, ...(answers ?? []).map(({ question, answer }) => `Question: ${question}\nAnswer: ${answer}`)].filter(Boolean).join("\n\n");
