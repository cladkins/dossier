import { describe, expect, it } from "vitest";

import { answerLength, answerPieces, placeholdersIn, withFormAnswers } from "./form-answers";

describe("answers for an application form (public issue 153)", () => {
  const answer = "I can start after [your notice period]. I'd ask for [your salary], from [your notice period] on.";

  it("finds what's left to fill in, each once, and nothing in an answer without any", () => {
    expect(placeholdersIn(answer)).toEqual(["[your notice period]", "[your salary]"]);
    expect(placeholdersIn("I led the redesign [1].")).toEqual([]);
    expect(placeholdersIn("[]\n[a\nb]")).toEqual([]);
  });

  it("shows placeholders apart from the text, losing none of it", () => {
    const pieces = answerPieces(answer);
    expect(pieces.map((piece) => piece.text).join("")).toBe(answer);
    expect(pieces.filter((piece) => piece.placeholder).map((piece) => piece.text)).toEqual(["[your notice period]", "[your salary]", "[your notice period]"]);
    expect(answerPieces("Yes.")).toEqual([{ text: "Yes.", placeholder: false }]);
  });

  it("counts words and characters as a form does", () => {
    expect(answerLength("I led it.\n\nIt worked.")).toBe("5 words · 21 characters");
    expect(answerLength("Yes")).toBe("1 word · 3 characters");
    expect(answerLength("a ".repeat(1200).trim())).toBe("1,200 words · 2,399 characters");
  });

  it("puts a reply and its answers in one text for the next request", () => {
    expect(withFormAnswers("Ready.", [{ question: "Why us?", answer: "I like payments." }])).toBe("Ready.\n\nQuestion: Why us?\nAnswer: I like payments.");
    expect(withFormAnswers("", [{ question: "Why us?", answer: "I like payments." }])).toBe("Question: Why us?\nAnswer: I like payments.");
    expect(withFormAnswers("Ready.", null)).toBe("Ready.");
  });
});
