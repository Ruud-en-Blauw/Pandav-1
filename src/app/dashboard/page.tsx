import { DashboardView } from "@/components/dashboard/DashboardView";

export const metadata = {
  title: "Your briefs",
  description: "Open, duplicate, rename or delete the briefs saved in this browser.",
};

export default function DashboardPage() {
  return (
    <div data-tour="dashboard-list">
      <DashboardView />
    </div>
  );
}
