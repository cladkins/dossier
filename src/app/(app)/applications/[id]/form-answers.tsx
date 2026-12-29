"use client";

import { Copy } from "lucide-react";

import { toast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copy-text";
import { answerLength, answerPieces, placeholdersIn, type FormAnswer } from "@/lib/form-answers";

/** "A, B and C" */
const listOf = (names: readonly string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

async function copyAnswer(answer: string) {
  const missing = placeholdersIn(answer);
  if (!(await copyText(answer))) toast("That didn't copy. Select the text and copy it yourself.");
  else toast(missing.length > 0 ? `Copied the answer. Fill in ${listOf(missing)} before you send it.` : "Copied the answer.");
}

/**
 * Answers for an application form (public issue 153): each question with the
 * text that goes into its field, how long it is, and Copy for that text
 * alone. What the user still has to fill in stands out, and so does what
 * strict mode couldn't find in the profile or the posting.
 */
export function FormAnswers({ answers }: { answers: readonly FormAnswer[] }) {
  return (
    <ul aria-label="Answers for the form" className="flex flex-col gap-3">
      {answers.map(({ question, answer, unverified }, index) => (
        <li key={index} className="flex flex-col gap-1.5">
          {question && <p className="text-[12.5px] text-muted">{question}</p>}
          <div className="rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-ink">
            <p className="break-words whitespace-pre-wrap">
              {answerPieces(answer).map((piece, at) =>
                piece.placeholder ? (
                  <mark key={at} className="rounded-[4px] bg-warning-surface px-0.5 font-medium text-warning">
                    {piece.text}
                  </mark>
                ) : (
                  piece.text
                ),
              )}
            </p>
          </div>
          {unverified && unverified.length > 0 && (
            <p className="text-[12.5px] text-warning">Check this: {listOf(unverified)}. It&apos;s not in your profile or the posting.</p>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-muted tabular-nums">{answerLength(answer)}</span>
            <Button variant="secondary" size="sm" onClick={() => void copyAnswer(answer)}>
              <Copy size={14} aria-hidden="true" />
              Copy <span className="sr-only">the answer{question ? ` to “${question}”` : ""}</span>
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
