"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { Mode, Point } from "@/engine/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/Toast";
import { ClarityBar } from "@/components/feedback/ClarityBar";
import { FocusRing } from "@/components/feedback/FocusRing";
import { HighlightSpan } from "@/components/feedback/HighlightSpan";
import { ModeSegmentedControl, ModeTag } from "@/components/feedback/ModeTag";
import { Quote } from "@/components/feedback/Quote";
import { RequestHighlights } from "@/components/feedback/RequestHighlights";
import { StatusChip } from "@/components/feedback/StatusChip";

const SAMPLE_REQUEST =
  "We need an online ordering page for Rosie's Bakery before Easter, maybe with a warm feel and fast delivery.";

const SAMPLE_POINTS: Point[] = [
  {
    id: "P1",
    text: "Online ordering page for Rosie's Bakery",
    kind: "feature",
    mode: "lock",
    priority: "must",
    status: "confirmed",
    owner: "me",
    evidence: { source: "request", quote: "an online ordering page for Rosie's Bakery" },
    vagueWords: [],
    blocks: [],
    editedByUser: false,
  },
  {
    id: "P2",
    text: "Visual direction: warm feel",
    kind: "style",
    mode: "flex",
    priority: "should",
    status: "unclear",
    owner: "me",
    evidence: { source: "request", quote: "a warm feel" },
    vagueWords: ["warm feel"],
    blocks: [],
    editedByUser: false,
  },
  {
    id: "P3",
    text: "Delivery speed target",
    kind: "constraint",
    mode: "unset",
    priority: "should",
    status: "missing",
    owner: "client",
    evidence: null,
    vagueWords: ["fast"],
    blocks: [],
    editedByUser: false,
  },
];

export function GalleryClient() {
  const { show } = useToast();
  const [mode, setMode] = useState<Mode>("lock");
  const [clarity, setClarity] = useState(0.56);
  const [focusId, setFocusId] = useState<string | null>("P1");
  const [tags, setTags] = useState(["Next.js", "Accessibility", "Design Systems"]);

  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      <header className="space-y-2 border-b border-border pb-6">
        <p className="font-sub text-xs uppercase tracking-widest text-muted-foreground">
          Development Only · Design System
        </p>
        <h1 className="font-display text-3xl font-bold text-foreground sm:text-4xl">
          BriefReady Component Gallery
        </h1>
        <p className="font-sans text-base text-muted-foreground">
          Every primitive and feedback component rendered in its supported states. Hidden when{" "}
          <code className="font-mono text-xs">NEXT_PUBLIC_APP_ENV=production</code>.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="font-sub text-xl font-semibold text-foreground">Feedback Components</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">StatusChip</h3>
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status="confirmed" />
              <StatusChip status="unclear" />
              <StatusChip status="missing" />
              <StatusChip status="on_hold" />
              <StatusChip status="tbc" />
            </div>
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">
              ModeTag &amp; Segmented Control
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <ModeTag mode="lock" />
              <ModeTag mode="flex" />
              <ModeTag mode="unset" />
            </div>
            <ModeSegmentedControl value={mode} onChange={setMode} label="Demo mode control" />
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-sub text-base font-semibold text-foreground">ClarityBar</h3>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setClarity(0.24)}>
                  24%
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setClarity(0.56)}>
                  56%
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setClarity(0.88)}>
                  88%
                </Button>
              </div>
            </div>
            <ClarityBar value={clarity} />
            <ClarityBar value={clarity} compact />
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">
              Quote (JetBrains Mono only)
            </h3>
            <Quote source="request" quote="an online ordering page for Rosie's Bakery" />
            <Quote source="answer" quote="Closed Sundays, open 8am-4pm Mon-Sat." />
            <Quote source="client" quote="Confirmed via read-back review." />
          </Card>

          <Card className="space-y-4 rounded-xl p-6 lg:col-span-2">
            <h3 className="font-sub text-base font-semibold text-foreground">
              HighlightSpan &amp; RequestHighlights
            </h3>
            <div className="flex flex-wrap gap-3 font-sans text-base">
              <HighlightSpan pointId="P1" status="confirmed" quote="Confirmed span" />
              <HighlightSpan pointId="P2" status="unclear" quote="Unclear span" />
              <HighlightSpan pointId="P3" status="missing" quote="Missing span" />
              <HighlightSpan pointId="P4" status="on_hold" quote="On hold span" />
            </div>
            <div className="rounded-lg border border-border bg-elevated/40 p-4">
              <RequestHighlights
                request={SAMPLE_REQUEST}
                points={SAMPLE_POINTS}
                focusPointId={focusId}
                onSelect={(id) => setFocusId(id)}
              />
            </div>
          </Card>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-sub text-xl font-semibold text-foreground">UI Primitives</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">Buttons</h3>
            <div className="flex flex-wrap gap-3">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="primary" disabled>
                Disabled
              </Button>
            </div>
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">
              Chips &amp; FocusRing
            </h3>
            <div className="flex flex-wrap gap-2">
              <Chip>Default</Chip>
              <Chip variant="primary">Primary</Chip>
              <Chip variant="outline">Outline</Chip>
              {tags.map((tag) => (
                <Chip
                  key={tag}
                  onRemove={() => setTags((prev) => prev.filter((t) => t !== tag))}
                  removeLabel={`Remove ${tag}`}
                >
                  {tag}
                </Chip>
              ))}
            </div>
            <FocusRing className="p-2">
              <Input aria-label="Focus ring demo input" placeholder="Tab here to see FocusRing" />
            </FocusRing>
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">
              Inputs &amp; Textarea
            </h3>
            <div className="space-y-3">
              <label htmlFor="gallery-input" className="block font-sans text-sm font-medium">
                Sample Input
              </label>
              <Input id="gallery-input" placeholder="e.g. Rosie's Bakery" />
              <label htmlFor="gallery-textarea" className="block font-sans text-sm font-medium">
                Sample Textarea
              </label>
              <Textarea id="gallery-textarea" placeholder="Paste client request..." />
            </div>
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">
              Tabs, Toast &amp; Dialog
            </h3>
            <Tabs defaultValue="first">
              <TabsList>
                <TabsTrigger value="first">Overview</TabsTrigger>
                <TabsTrigger value="second">Evidence</TabsTrigger>
              </TabsList>
              <TabsContent value="first" className="pt-3 font-sans text-sm text-muted-foreground">
                Overview tab content.
              </TabsContent>
              <TabsContent value="second" className="pt-3 font-sans text-sm text-muted-foreground">
                Evidence tab content.
              </TabsContent>
            </Tabs>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button variant="secondary" onClick={() => show("Saved to local brief")}>
                Trigger Toast
              </Button>
              <Dialog>
                <DialogTrigger render={<Button variant="outline">Open Dialog</Button>} />
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Confirm action</DialogTitle>
                    <DialogDescription>
                      This dialog uses semantic controls and traps focus.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button variant="primary">Continue</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">
              Skeleton &amp; EmptyState
            </h3>
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-16 w-full" />
            </div>
            <EmptyState
              icon={<Sparkles aria-hidden="true" className="size-5" />}
              title="No requirements yet"
              description="Paste a client request on the Intake step to extract requirements."
              action={<Button variant="primary">Go to Intake</Button>}
            />
          </Card>

          <Card className="space-y-4 rounded-xl p-6">
            <h3 className="font-sub text-base font-semibold text-foreground">ErrorState</h3>
            <ErrorState code="RATE_LIMITED" onRetry={() => show("Retrying...")} />
            <ErrorState code="AI_TIMEOUT" onRetry={() => show("Retrying...")} />
            <ErrorState code="AI_INVALID" onRetry={() => show("Retrying...")} />
          </Card>
        </div>
      </section>
    </main>
  );
}
