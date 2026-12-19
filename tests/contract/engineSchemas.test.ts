// @vitest-environment node
import { expect, expectTypeOf, it, vi } from "vitest";
import type { z } from "zod";
import bakery from "../../fixtures/mockBriefs/bakery.json";
import { mockProvider } from "@/ai/mockProvider";
import { POST as extract } from "@/app/api/extract/route";
import { GET as health } from "@/app/api/health/route";
import * as ai from "@/ai/schemas";
import type { Brief } from "@/engine/types";
import { BriefSchema, PointSchema } from "@/engine/schemas";
import { migrateBrief } from "@/engine/validate";
import {
  ApiErrorSchema, ExtractRequestSchema, FollowupResponseSchema,
  HealthResponseSchema, QuestionResponseSchema, TeamSplitRequestSchema,
} from "@/engine/api";

it("mirrors the complete v2 brief and shares the point schema with the provider", () => {
  expectTypeOf<z.output<typeof BriefSchema>>().toMatchTypeOf<Brief>();
  expectTypeOf<Brief>().toMatchTypeOf<z.output<typeof BriefSchema>>();
  expect(ai.PointSchema).toBe(PointSchema);
  const bakeryV2 = migrateBrief(bakery)!;
  expect(BriefSchema.parse(bakeryV2)).toEqual(bakeryV2);
  expect(BriefSchema.safeParse({ ...bakeryV2, request: "", points: [], clarity: 0 }).success).toBe(true);
});

it("rejects unsupported versions, invalid data and incomplete saved intake", () => {
  const bakeryV2 = migrateBrief(bakery)!;
  const member = { id: "M1", name: "Sam", skills: [], hoursPerWeek: Infinity };
  for (const patch of [
    { version: 1 }, { version: 3 }, { clarity: NaN }, { clarity: -0.1 }, { clarity: 1.1 },
    { readback: { status: "maybe", corrections: [] } }, { intake: { who: "Sam" } },
    { points: [{ ...bakeryV2.points[0], status: "deferred" }] }, { team: [member] },
    { tasks: [{ id: "T1" }] }, { questions: [null] },
  ]) {
    expect(BriefSchema.safeParse({ ...bakeryV2, ...patch }).success).toBe(false);
  }
});

it("checks the full request length without trimming the original", () => {
  const request = " " + "a".repeat(7998) + "\n";
  const input = { request, intake: { who: "Sam" } };
  expect(ExtractRequestSchema.parse(input)).toEqual(input);
  expect(ExtractRequestSchema.safeParse({ request: request + " " }).success).toBe(false);
  expect(ExtractRequestSchema.safeParse({ request: " \n " }).success).toBe(false);
});

it("verifies provider claims before returning an extraction", async () => {
  vi.stubEnv("AI_PROVIDER", "mock");
  const request = "  Modern menu.\n";
  const point = PointSchema.parse(bakery.points[0]);
  const provider = vi.spyOn(mockProvider, "extract").mockResolvedValueOnce({
    points: [
      point,
      { ...point, id: "P2", evidence: { source: "answer", quote: "menu", questionId: "Q1" } },
    ],
    vagueWords: ["MODERN", "modern"],
  });
  try {
    const response = await extract(new Request("http://localhost/api/extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request }),
    }));
    expect(provider).toHaveBeenCalledWith({ request });
    expect(response.status).toBe(200);
    const result = ai.ExtractResponseSchema.parse(await response.json());
    expect(result.vagueWords).toEqual(["modern"]);
    expect(result.points).toHaveLength(2);
    for (const candidate of result.points) {
      expect(candidate).toMatchObject({ status: "unclear", evidence: null });
    }
  } finally {
    provider.mockRestore();
    vi.unstubAllEnvs();
  }
});

it("checks reply limits, optional follow-up and the exact error vocabulary", () => {
  const response = { type: "pin_down", text: "When?", why: "Schedule" };
  for (const n of [1, 2, 4, 5]) {
    const quickReplies = Array(n).fill("Tomorrow");
    expect(QuestionResponseSchema.safeParse({ ...response, quickReplies }).success).toBe(n === 2 || n === 4);
  }
  expect(FollowupResponseSchema.parse({ followUp: null })).toEqual({ followUp: null });
  expect(ApiErrorSchema.safeParse({ error: { code: "INVALID_GRAPH", message: "Invalid" } }).success).toBe(false);
});

it("requires confirmed team input while the existing route handles legacy holds", () => {
  const team = [{ id: "M1", name: "Sam", skills: [], hoursPerWeek: 20 }];
  const points = bakery.points.slice(0, 3);
  expect(TeamSplitRequestSchema.safeParse({ team, points: points.slice(0, 2) }).success).toBe(true);
  expect(TeamSplitRequestSchema.safeParse({ team, points }).success).toBe(false);
  expect(ai.TeamSplitRequestSchema.safeParse({ team, points }).success).toBe(true);
});

it("validates the health GET result without a JSON request body", async () => {
  expect(HealthResponseSchema.parse(await health().json()).ok).toBe(true);
});
