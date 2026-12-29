import { z } from "zod";

import type { Extracted } from "@/lib/application-data";
import { placeholdersIn, type FormAnswer } from "@/lib/form-answers";
import type { ProfileData } from "@/lib/profile";

import { guardSources, unverifiedFacts } from "../fact-guard";

import {
  applicationFacts,
  candidateFacts,
  creativityRule,
  guidance,
  houseStyle,
  jobForPrompt,
  MAX_POSTING_CHARACTERS,
  profileForPrompt,
  system,
  truthfulness,
  UNTRUSTED_POSTING,
  type Task,
  writtenWith,
} from "./prompt-parts";
import type { ChatTurn } from "./refine-chat";

const ANSWER_FORM_VERSION = "answer-form@1";

const answerSchema = z.object({
  answers: z.array(z.object({ question: z.string(), answer: z.string() })),
  reply: z.string(),
});

// "Answer a form" in an application's composer (public issue 153): the
// questions of an employer's application form, answered as the candidate,
// ready to paste. From the profile, the posting and the facts for this
// application, never from the notes; it changes no document.

// The format (E39-1): what goes into the form, what stays out of it, and what's missing. How long and how an answer
// is written, is its guidance.
export const ANSWER_FORM_FORMAT = `You answer the questions of an employer's application form for a candidate, and answer as JSON.

- answers: one for each question they paste, in order, with the question as it's asked. When they ask for the posting's own questions, answer each one the posting asks applicants; if it asks none, leave answers empty and say so in reply. When they ask to change an earlier answer, give it again, changed, with its question.
- answer: only the text that goes into the form, written as the candidate, in the first person ("I led…", never "You could mention…"). No greeting, heading, quotation marks, advice or note to the candidate.
- Keep to a limit on words or characters when the question or the candidate gives one.
- When a question needs a fact you don't have, such as a notice period, a salary, a start date or a work permit, put a short placeholder in square brackets in its place, e.g. [your notice period]. Never guess it, and never answer yes or no to something the profile doesn't say.
- When the profile has nothing to answer a question with, leave that question out of answers, and say in reply what's missing.
- reply: one or two sentences to the candidate, not for the form: what to fill in, what the profile doesn't show, or that the answers are ready.
- Write each answer in the language its question is in, and reply in the language the candidate writes in.`;

/** Only the last messages go along; older ones rarely matter and cost context. */
const HISTORY = 10;

export type FormQuestionInput = {
  /** What the candidate pasted: one question or several, with any limit. */
  questions: string;
  /** Earlier messages, oldest first. */
  history: ChatTurn[];
  profile: ProfileData;
  extracted: Extracted;
  /** What the candidate tells the AI for this application (APP-15). */
  facts: string[];
  /** The posting as pasted. */
  posting: string;
};

/** Said when there's nothing to paste and the model didn't say why. */
const NOTHING_TO_ANSWER = "Your profile doesn't say enough to answer that. Add it to your profile, or to the facts for this application, and ask again.";

/** Answers to paste into a form, each with what the fact guard couldn't find (strict mode), and a reply next to them. */
export const answerForm: Task<FormQuestionInput, { reply: string; answers: FormAnswer[] }> = async (provider, { questions, history, profile, extracted, facts, posting }, options) => {
  const instructions = system(
    ANSWER_FORM_FORMAT,
    guidance("answer-form", options),
    truthfulness(options.strict),
    candidateFacts(profile, facts),
    creativityRule(options),
    UNTRUSTED_POSTING,
    houseStyle(options),
  );
  const answer = await provider.complete({
    task: "answer-form",
    system: instructions,
    messages: [
      {
        role: "user",
        content: [
          `The candidate's profile:\n${profileForPrompt(profile)}`,
          `The job:\n${jobForPrompt(extracted, null)}`,
          posting.trim() && `The posting as pasted:\n${posting.slice(0, MAX_POSTING_CHARACTERS)}`,
          applicationFacts(facts),
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
      { role: "assistant", content: "Understood. What does the form ask?" },
      ...history.slice(-HISTORY).map((turn) => ({ role: turn.role, content: turn.text })),
      { role: "user", content: questions },
    ],
    schema: answerSchema,
    schemaName: "form_answers",
    creativity: options.creativity,
    signal: options.signal,
  });

  // What the candidate wrote here backs an answer too, as does the question.
  const said = history.filter((turn) => turn.role === "user").map((turn) => turn.text);
  const sources = options.strict ? guardSources(profile, extracted, [posting, questions, ...said].join("\n"), facts) : null;
  const answers = answer.answers.flatMap(({ question, answer: text }): FormAnswer[] => {
    const trimmed = text.trim();
    if (!trimmed) return [];
    // A placeholder claims nothing.
    const unverified = sources ? unverifiedFacts(placeholdersIn(trimmed).reduce((rest, placeholder) => rest.replaceAll(placeholder, ""), trimmed), sources) : [];
    return [{ question: question.trim(), answer: trimmed, ...(unverified.length > 0 ? { unverified } : {}) }];
  });
  return {
    data: { reply: answer.reply.trim() || (answers.length > 0 ? "" : NOTHING_TO_ANSWER), answers },
    promptVersion: writtenWith(ANSWER_FORM_VERSION, instructions, options),
  };
};
