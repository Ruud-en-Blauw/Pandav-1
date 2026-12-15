// Stand-in for Arnav's stub; Arnav to review.
export const dynamic = "force-dynamic";

export async function POST() {
  return Response.json(
    {
      wip: true,
      feature: "client-link",
      message: "Client live link is planned for a later release.",
      plannedFor: "Later",
    },
    { status: 501 },
  );
}
