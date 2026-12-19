import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main
      id="main"
      role="status"
      aria-busy="true"
      aria-label="Loading"
      className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-16"
    >
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-24 w-full" />
      <span className="sr-only">Loading</span>
    </main>
  );
}
