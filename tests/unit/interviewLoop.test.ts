import { describe, it, expect } from "vitest";
import bakeryJson from "../../fixtures/mockBriefs/bakery.json";
import type { Brief, Question } from "@/engine/types";
import { shouldStopInterview } from "@/engine/clarity";
import { nextPoint } from "@/engine/rank";
import { reducer } from "@/engine/reducer";
import {
  briefToMarkdown,
  planPromptToMarkdown,
  clientQuestionsToText,
  briefToJson,
} from "@/engine/exports";
import { mockProvider } from "@/ai/mockProvider";

const bakery = bakeryJson as unknown as Brief;
const AT = "2026-12-10T10:00:00.000Z";
const MAX_QUESTIONS = 7;

async function runInterview(start: Brief): Promise<{ brief: Brief; asked: Question[] }> {
  let brief = start;
  const asked: Question[] = [];

  for (let i = 0; i < MAX_QUESTIONS; i++) {
    const p = nextPoint(brief, []);
    if (!p) break;

    const q = await mockProvider.question({
      point: p,
      context: { request: brief.request, answered: brief.questions },
    });

    const question: Question = {
      id: `Q${i + 1}`,
      pointId: p.id,
      type: q.type,
      text: q.text,
      why: q.why,
      quickReplies: q.quickReplies,
      askedTo: "me",
    };
    const reply =
      question.quickReplies[0] === "Not sure"
        ? question.quickReplies[1]
        : question.quickReplies[0];

    brief = reducer(brief, { type: "ADD_QUESTION", question });
    brief = reducer(brief, {
      type: "ANSWER_QUESTION",
      questionId: question.id,
      answer: reply,
      at: AT,
    });
    asked.push(question);

    if (shouldStopInterview(brief)) break;
  }

  return { brief, asked };
}

describe("interview loop on bakery fixture (no UI)", () => {
  it("reaches clarity >= 0.8 within 7 questions with no must point unclear", async () => {
    const { brief, asked } = await runInterview(bakery);

    expect(asked.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    expect(brief.clarity).toBeGreaterThanOrEqual(0.8);
    expect(
      brief.points.some((p) => p.priority === "must" && p.status === "unclear")
    ).toBe(false);
    expect(shouldStopInterview(brief)).toBe(true);
  });

  it("every answered point gets answer evidence", async () => {
    const { brief, asked } = await runInterview(bakery);
    for (const q of asked) {
      const p = brief.points.find((x) => x.id === q.pointId)!;
      expect(p.status).toBe("confirmed");
      expect(p.evidence?.source).toBe("answer");
    }
  });
});

describe("exports on the interviewed brief", () => {
  it("briefToMarkdown bullets map only to real point texts", async () => {
    const { brief } = await runInterview(bakery);
    const md = briefToMarkdown(brief);
    const bullets = md.split("\n").filter((l) => l.startsWith("- "));
    expect(bullets.length).toBeGreaterThan(0);
    for (const line of bullets) {
      const body = line.slice(2).replace(/ \(To be confirmed\)$/, "");
      expect(brief.points.some((p) => p.text === body)).toBe(true);
    }
  });

  it("planPromptToMarkdown bullets map to point texts or placeholders", async () => {
    const { brief } = await runInterview(bakery);
    const md = planPromptToMarkdown(brief);
    const allowed = new Set(["None", "To be confirmed"]);
    const bullets = md.split("\n").filter((l) => l.startsWith("- "));
    for (const line of bullets) {
      const body = line.slice(2).replace(/ \(To be confirmed\)$/, "");
      if (allowed.has(body)) continue;
      expect(brief.points.some((p) => p.text === body)).toBe(true);
    }
  });

  it("clientQuestionsToText lists exactly brief.clientQuestions", () => {
    const withClient: Brief = {
      ...bakery,
      clientQuestions: ["Who writes the copy?", "Which card provider?"],
    };
    expect(clientQuestionsToText(withClient)).toBe(
      "1. Who writes the copy?\n2. Which card provider?"
    );
  });

  it("briefToJson parses back deep-equal to the brief", async () => {
    const { brief } = await runInterview(bakery);
    const { schedule: _schedule, ...saved } = JSON.parse(briefToJson(brief));
    void _schedule;
    expect(saved).toEqual(brief);
  });
});
