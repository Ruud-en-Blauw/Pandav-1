"use client";

import "./dashboard.css";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Sparkles } from "lucide-react";
import { SAMPLE_BRIEF, useBriefs } from "@/engine/store/BriefProvider";
import { GlassButton } from "@/components/glass/GlassButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { BriefCard } from "./BriefCard";
import { briefClarity, computeStats, deriveStage, stageHref } from "./briefMeta";

type SortKey = "updated" | "clarity";

const ROADMAP_ITEMS = [
  {
    title: "Scope Creep Check",
    summary: "Compare new client asks against your approved brief before quoting extras.",
  },
  {
    title: "Client Live Link",
    summary: "Send clients a read-only link so they can sign off or flag edits directly.",
  },
  {
    title: "Voice & Chat Intake",
    summary: "Drop in a voice note or WhatsApp/Slack export instead of pasting text.",
  },
] as const;

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <li className="stroke-card px-4 py-3.5">
      <p className="font-sans text-sm text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-display text-2xl font-bold leading-8 text-foreground">{value}</p>
    </li>
  );
}

export function DashboardView() {
  const router = useRouter();
  const { briefs, hydrated, createBrief, openBrief, renameBrief, deleteBrief, duplicateBrief } =
    useBriefs();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("updated");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => computeStats(briefs), [briefs]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? briefs.filter((b) => {
          const { who, action, byWhen } = b.state.intake;
          return [b.title, who, action, byWhen, b.state.request].some((field) =>
            field.toLowerCase().includes(needle)
          );
        })
      : briefs;
    if (sort === "clarity") {
      return [...filtered].sort((a, b) => briefClarity(b.state) - briefClarity(a.state));
    }
    return filtered; // already newest first
  }, [briefs, query, sort]);

  const startNew = () => {
    const id = createBrief();
    openBrief(id);
    router.push("/intake");
  };

  const trySample = () => {
    const id = createBrief(SAMPLE_BRIEF);
    openBrief(id);
    router.push(stageHref(deriveStage(SAMPLE_BRIEF)));
  };

  const open = (id: string) => {
    const entry = briefs.find((b) => b.id === id);
    if (!entry) return;
    openBrief(id);
    router.push(stageHref(deriveStage(entry.state)));
  };

  const renameTarget = briefs.find((b) => b.id === renameId);
  const deleteTarget = briefs.find((b) => b.id === deleteId);

  const askRename = (id: string) => {
    setRenameValue(briefs.find((b) => b.id === id)?.title ?? "");
    setRenameId(id);
  };

  const confirmRename = () => {
    if (renameId) renameBrief(renameId, renameValue);
    setRenameId(null);
  };

  const confirmDelete = () => {
    if (deleteId) deleteBrief(deleteId);
    setDeleteId(null);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-[32px] font-bold leading-10 text-foreground">
            Your briefs
          </h1>
          <p className="font-sans text-base text-muted-foreground">
            Turn messy client messages into quote-ready briefs. Everything stays in this browser.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {briefs.length > 0 ? (
            <GlassButton variant="glass" onClick={trySample}>
              <Sparkles aria-hidden="true" className="size-4 text-primary" />
              Try demo brief
            </GlassButton>
          ) : null}
          <GlassButton variant={briefs.length > 0 ? "primary" : "glass"} onClick={startNew}>
            <Plus aria-hidden="true" className="size-4" />
            New brief
          </GlassButton>
        </div>
      </div>

      {!hydrated ? (
        <div aria-busy="true" aria-label="Loading briefs" className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-52" />
            ))}
          </div>
        </div>
      ) : briefs.length === 0 ? (
        <Card surface="glass" className="items-start gap-4 p-6">
          <h2 className="font-sub text-xl font-semibold text-foreground">Start your first brief</h2>
          <p className="max-w-prose font-sans text-base text-muted-foreground">
            Paste a client request and BriefReady shows what is confirmed, unclear or missing — and
            tracks your progress toward the 80% clarity target.
          </p>
          <div className="flex flex-wrap gap-3">
            <GlassButton variant="primary" onClick={startNew}>
              Start your first brief
            </GlassButton>
            <GlassButton variant="glass" onClick={trySample}>
              Try the sample request
            </GlassButton>
          </div>
        </Card>
      ) : (
        <>
          <ul aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Briefs" value={String(stats.briefs)} />
            <StatCard label="Average clarity" value={`${Math.round(stats.averageClarity * 100)}%`} />
            <StatCard label="Ready to hand off" value={String(stats.ready)} />
            <StatCard label="Open questions" value={String(stats.openQuestions)} />
          </ul>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Search briefs by title"
                placeholder="Search by client, project, or deadline"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="pl-10"
              />
            </div>
            <label className="flex items-center gap-2 font-sans text-sm font-medium text-muted-foreground">
              Sort by
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
                className="h-11 min-h-11 rounded-full border border-input bg-card/85 px-4 font-sans text-sm text-foreground backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="updated">Last edited</option>
                <option value="clarity">Clarity</option>
              </select>
            </label>
          </div>

          {visible.length === 0 ? (
            <p role="status" className="font-sans text-base text-muted-foreground">
              No briefs match &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((entry, index) => (
                <BriefCard
                  key={entry.id}
                  entry={entry}
                  index={index}
                  onOpen={open}
                  onRename={askRename}
                  onDuplicate={(id) => duplicateBrief(id)}
                  onDelete={setDeleteId}
                />
              ))}
            </ul>
          )}
        </>
      )}

      <Dialog open={renameTarget !== undefined} onOpenChange={(o) => !o && setRenameId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename brief</DialogTitle>
            <DialogDescription>Leave it empty to use the client name again.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              confirmRename();
            }}
          >
            <Input
              aria-label="Brief title"
              autoFocus
              value={renameValue}
              maxLength={120}
              onChange={(event) => setRenameValue(event.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenameId(null)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteTarget !== undefined} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this brief?</DialogTitle>
            <DialogDescription>
              {deleteTarget ? `"${deleteTarget.title}" ` : ""}is stored only in this browser. Deleting
              removes it from this device and it cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete brief
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section id="planned-features" aria-labelledby="planned-features-heading" className="mt-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="planned-features-heading" className="font-sub text-xl font-bold text-foreground">
            Coming soon
          </h2>
          <Badge variant="outline" className="text-xs">
            Planned roadmap
          </Badge>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {ROADMAP_ITEMS.map((item) => (
            <Card key={item.title} surface="glass" className="gap-2 p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-sub text-base font-semibold text-foreground">{item.title}</h3>
                <Badge variant="secondary">Soon</Badge>
              </div>
              <p className="font-sans text-sm leading-relaxed text-muted-foreground">
                {item.summary}
              </p>
            </Card>
          ))}
        </div>
      </section>
    </section>
  );
}
