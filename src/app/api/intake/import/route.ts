// Stand-in for Arnav's stub; Arnav to review.
export const dynamic = "force-dynamic";

export async function POST() {
  return Response.json(
    {
      wip: true,
      feature: "intake-import",
      message: "Voice & chat intake import is planned for a later release.",
      plannedFor: "Later",
    },
    { status: 501 },
  );
}
