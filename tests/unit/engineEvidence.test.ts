import { describe, expect, it } from "vitest";
import bakery from "../../fixtures/mockBriefs/bakery.json";
import type { Point, Question } from "@/engine/types";
import { findVagueWords } from "@/engine/lexicon";
import { migrateBrief } from "@/engine/validate";
import { normalise, verifyPoints, verifyQuote } from "@/engine/verify";

const fixture = migrateBrief(bakery)!;
const question: Question = {
  id: "Q1", pointId: "P1", askedTo: "me", type: "pin_down",
  text: "When is launch?", why: "Set a date", quickReplies: [], answer: "By Friday",
};
function claim(quote: string, text = quote): Point {
  return { ...fixture.points[0], text, evidence: { source: "request", quote } };
}

describe("receipts", () => {
  it("normalises a comparison copy and keeps the raw request and quotes intact", () => {
    const input = structuredClone(fixture);
    expect(verifyPoints(input.points, input.request, input.questions)).toEqual(fixture.points);
    expect(input).toEqual(fixture);
    expect(normalise("  “PRE—Order”   the\n cake… ")).toBe('"pre-order" the cake');
    expect(normalise("कल तक।")).toBe("कल तक");
    expect(verifyQuote("by Friday", { ...fixture, questions: [question] })).toBe(true);
  });

  it.each(["", "  ", "…?!", "—", "15 days", "free delivery"])(
    "clears absent, meaningless or invented evidence %j",
    quote => {
      const [point] = verifyPoints([claim(quote)], "Due in fifteen days — no extras.", []);
      expect(point).toMatchObject({ status: "unclear", evidence: null });
    }
  );

  it("requires the exact question, point and recipient even if text occurs elsewhere", () => {
    const point = claim("Friday");
    point.evidence = { source: "answer", quote: "Friday", questionId: "Q1" };
    const check = (questions: Question[]) => verifyPoints([point], "Friday", questions)[0];
    expect(check([question])).toEqual(point);
    for (const override of [{ id: "Q2" }, { pointId: "P2" }, { answer: "Monday" }, { answer: undefined }]) {
      expect(check([{ ...question, ...override }]).evidence).toBeNull();
    }
    expect(check([question, question]).evidence).toBeNull();
    point.evidence.source = "client";
    expect(check([question]).evidence).toBeNull();
    expect(check([{ ...question, askedTo: "client" }])).toEqual(point);
    point.evidence = { source: "request", quote: "Friday" };
    expect(verifyPoints([point], "Monday", [question])[0].evidence).toBeNull();
  });

  it.each([
    ["₹15000", "₹150000"], ["₹15", "₹15,000"], ["50", "150"], ["20", "20.75"],
    ["10", "10/12/2026"], ["login system", "We do not need a login system"],
    ["login", "We don't want login"], ["login", "Login is not required"],
  ])("keeps the substring matcher but withholds confirmation for %s in %s", (quote, request) => {
    expect(verifyQuote(quote, { ...fixture, request })).toBe(true);
    expect(verifyPoints([claim(quote)], request, [])[0].status).toBe("unclear");
  });

  it("accepts explicit exclusions and a full amount elsewhere in the same request", () => {
    const excluded = { ...claim("No login"), kind: "out_of_scope" as const };
    const points = [excluded, { ...claim("₹15000"), id: "P2" }];
    expect(verifyPoints(points, "No login. ₹150000 for hosting, ₹15000 for design.", [])).toEqual(points);
  });

  it("never promotes an unresolved point or treats an unsupported edit as a receipt", () => {
    const edited = { ...claim("₹25,000", "Budget ₹50,000"), editedByUser: true };
    const [result] = verifyPoints([edited], "Budget ₹25,000", []);
    expect(result).toMatchObject({ status: "unclear", evidence: null });
    for (const status of ["missing", "on_hold", "unclear"] as const) {
      expect(verifyPoints([{ ...claim("Friday"), status }], "Friday", [])[0].status).toBe(status);
    }
  });
});

describe("vague terms", () => {
  it("matches whole terms in first-occurrence order across Unicode text", () => {
    expect(findVagueWords("Breakfast, superfast, fastहै, आधुनिकFAST, FAST, fast, user-friendly, ASAP!"))
      .toEqual(["fast", "user-friendly", "ASAP"]);
  });

  it("deduplicates provider flags and retains provenance for ambiguous language", () => {
    const point = { ...claim("A modern design"), vagueWords: ["Modern", "MODERN", "warm"] };
    expect(verifyPoints([point], point.text, [])[0]).toMatchObject({
      status: "unclear", evidence: point.evidence, vagueWords: ["modern", "warm"],
    });
  });
});
