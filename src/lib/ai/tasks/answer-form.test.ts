import { describe, expect, it } from "vitest";

import type { Extracted } from "@/lib/application-data";
import { demoProfile } from "@/lib/demo-profile";

import { MockProvider } from "../providers/mock";
import { answerForm } from "./answer-form";
import { isAnswer } from "./answer-question";
import type { TaskOptions } from "./prompt-parts";

const extracted: Extracted = { title: "Senior Product Designer · Ledgerly", company: "Ledgerly", role: "Senior Product Designer", location: "Amsterdam", mode: "", salary: "", deadline: null, requirements: [], asksForReferences: false, language: "English" };
const input = { profile: demoProfile(), extracted, facts: ["Available from March"], posting: "Ledgerly is hiring. Tell us: why payments?", questions: "Why do you want to work here? (max 300 characters)", history: [] };
const options: TaskOptions = { creativity: "BALANCED", strict: true, language: "German" };
const answering = (answers: { question: string; answer: string }[], reply = "Ready to paste.") => new MockProvider({ reply: () => ({ answers, reply }) });

describe("answers for an application form (public issue 153)", () => {
  it("sends the profile, the posting, the facts and the question, and asks for the candidate's own voice", async () => {
    const ai = answering([{ question: "Why do you want to work here?", answer: "I design calm tools for people who move money." }]);
    const { data, promptVersion } = await answerForm(ai, input, options);
    expect(data).toEqual({ reply: "Ready to paste.", answers: [{ question: "Why do you want to work here?", answer: "I design calm tools for people who move money." }] });
    expect(promptVersion).toBe("answer-form@1");
    expect(isAnswer(promptVersion)).toBe(true);
    const [call] = ai.calls;
    expect(call.system).toContain("in the first person");
    expect(call.system).toContain("Use only facts that are in the candidate's profile");
    // A form is answered in its own language, whatever the documents are in.
    expect(call.system).toContain("in the language its question is in");
    expect(call.system).not.toContain("Write everything in German");
    expect(call.messages.at(-1)).toEqual({ role: "user", content: input.questions });
    const material = JSON.stringify(call.messages[0]);
    for (const part of ["Northwind Logistics", "why payments?", "Available from March"]) expect(material).toContain(part);
    // Contact details never go along.
    expect(JSON.stringify(call)).not.toContain(input.profile.basics.email);
  });

  it("marks what the profile and the posting don't back, but not a placeholder or what the candidate said here", async () => {
    const answers = [{ question: "Your impact?", answer: "I grew Kubernetes adoption by 85% at Ledgerly, as the Zephyr team knows. I can start in [your notice period, e.g. 45 days]." }];
    const history = [{ role: "user" as const, text: "I worked with the Zephyr team." }];
    const strict = await answerForm(answering(answers), { ...input, history }, options);
    expect(strict.data.answers[0].unverified).toEqual(["Kubernetes", "85%"]);
    const free = await answerForm(answering(answers), { ...input, history }, { ...options, strict: false });
    expect(free.data.answers[0]).not.toHaveProperty("unverified");
  });

  it("drops an empty answer, and says what to do when nothing is left and the model didn't", async () => {
    const some = await answerForm(answering([{ question: "A?", answer: " " }, { question: "B?", answer: " Yes. " }], "Your profile doesn't say A."), input, options);
    expect(some.data).toEqual({ reply: "Your profile doesn't say A.", answers: [{ question: "B?", answer: "Yes." }] });
    const none = await answerForm(answering([], " "), input, options);
    expect(none.data).toEqual({ reply: expect.stringMatching(/^Your profile doesn't say enough to answer that\./), answers: [] });
  });
});
