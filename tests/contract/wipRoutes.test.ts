// @vitest-environment node
import { describe, it, expect } from "vitest";
import { POST as scopeCheckPOST } from "@/app/api/scope-check/route";
import { POST as clientLinkPOST } from "@/app/api/client-link/route";
import { POST as intakeImportPOST } from "@/app/api/intake/import/route";

describe("Round 2 WIP stub routes", () => {
  it.each([
    { name: "scope-check", handler: scopeCheckPOST },
    { name: "client-link", handler: clientLinkPOST },
    { name: "intake-import", handler: intakeImportPOST },
  ])("$name returns 501 with WIP payload", async ({ name, handler }) => {
    const res = await handler();
    expect(res.status).toBe(501);
    const body = await res.json();
    expect(body).toEqual({
      wip: true,
      feature: name,
      message: expect.any(String),
      plannedFor: "Later",
    });
  });
});
