"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAuthAdapter, useAuth } from "@/lib/auth";

type AccountSession = {
  id?: string;
  token?: string;
  createdAt?: string;
  expiresAt?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

function formatDevice(userAgent?: string | null): string {
  if (!userAgent) return "Unknown device";

  let browser = "Browser";
  if (userAgent.includes("Edg/")) browser = "Edge";
  else if (userAgent.includes("Chrome/")) browser = "Chrome";
  else if (userAgent.includes("Firefox/")) browser = "Firefox";
  else if (userAgent.includes("Safari/")) browser = "Safari";

  let os = "Unknown OS";
  if (/iPhone|iPad|iPod/.test(userAgent)) os = "iOS";
  else if (userAgent.includes("Android")) os = "Android";
  else if (/Mac OS X|Macintosh/.test(userAgent)) os = "macOS";
  else if (userAgent.includes("Windows")) os = "Windows";
  else if (userAgent.includes("Linux")) os = "Linux";

  return `${browser} on ${os}`;
}

function formatDate(value?: string | null): string {
  if (!value) return "Unknown date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function clearBriefReadyStorage(): void {
  if (typeof window === "undefined") return;
  for (const kind of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[kind];
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith("briefready:")) keysToRemove.push(key);
      }
      for (const key of keysToRemove) storage.removeItem(key);
    } catch {
      // Storage unavailable: ignore.
    }
  }
}

export default function AccountPage() {
  const router = useRouter();
  const { session, status: authStatus, signOut } = useAuth();

  const [nameInput, setNameInput] = useState("");
  const [nameInitialized, setNameInitialized] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [nameSuccess, setNameSuccess] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [currentToken, setCurrentToken] = useState<string | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [sessionActionError, setSessionActionError] = useState<string | null>(null);
  const [revokingToken, setRevokingToken] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const [signingOut, setSigningOut] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);

  useEffect(() => {
    if (session?.user.name && !nameInitialized) {
      setNameInput(session.user.name);
      setNameInitialized(true);
    }
  }, [session?.user.name, nameInitialized]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const [listRes, currentRes] = await Promise.all([
        fetch("/api/auth/list-sessions", {
          credentials: "include",
          headers: { accept: "application/json" },
        }),
        fetch("/api/auth/get-session", {
          credentials: "include",
          headers: { accept: "application/json" },
        }),
      ]);

      if (!listRes.ok) {
        setSessionsError("Could not load your active sessions.");
        return;
      }

      const listData = (await listRes.json().catch(() => [])) as unknown;
      setSessions(Array.isArray(listData) ? (listData as AccountSession[]) : []);

      if (currentRes.ok) {
        const currentData = (await currentRes.json().catch(() => null)) as {
          session?: { token?: string };
        } | null;
        setCurrentToken(currentData?.session?.token ?? null);
      }
    } catch {
      setSessionsError("Could not load your active sessions.");
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === "authenticated") {
      void loadSessions();
    }
  }, [authStatus, loadSessions]);

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = nameInput.trim();
    setNameSuccess(null);
    setNameError(null);

    if (!trimmed) {
      setNameError("Enter a name before saving.");
      return;
    }

    setSavingName(true);
    try {
      const res = await fetch("/api/auth/update-user", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });

      if (!res.ok) {
        setNameError("Could not update your name. Please try again.");
        return;
      }

      setNameInput(trimmed);
      setNameSuccess("Name updated.");
      void getAuthAdapter().refresh();
    } catch {
      setNameError("Could not update your name. Please try again.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleRevokeSession(token: string) {
    setSessionActionError(null);
    setRevokingToken(token);
    try {
      const res = await fetch("/api/auth/revoke-session", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (!res.ok) {
        setSessionActionError("Could not revoke that session. Please try again.");
        return;
      }

      setSessions((prev) => prev.filter((item) => item.token !== token));
    } catch {
      setSessionActionError("Could not revoke that session. Please try again.");
    } finally {
      setRevokingToken(null);
    }
  }

  async function handleRevokeOtherSessions() {
    setSessionActionError(null);
    setRevokingOthers(true);
    try {
      const res = await fetch("/api/auth/revoke-other-sessions", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        setSessionActionError("Could not sign out of other devices. Please try again.");
        return;
      }

      setSessions((prev) =>
        currentToken ? prev.filter((item) => item.token === currentToken) : prev,
      );
    } catch {
      setSessionActionError("Could not sign out of other devices. Please try again.");
    } finally {
      setRevokingOthers(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      router.push("/");
    } finally {
      setSigningOut(false);
    }
  }

  async function handleDeleteAccount() {
    if (confirmText !== "DELETE") return;
    setDeleting(true);
    setDeleteError(null);
    setNeedsReauth(false);

    try {
      const res = await fetch("/api/auth/delete-user", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (res.ok) {
        clearBriefReadyStorage();
        window.location.assign("/");
        return;
      }

      if (res.status === 400 || res.status === 401 || res.status === 403) {
        setNeedsReauth(true);
        setDeleteError("For safety, sign in again, then delete within 5 minutes.");
        return;
      }

      setDeleteError("Could not delete your account. Please try again.");
    } catch {
      setDeleteError("Could not delete your account. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  function handleDeleteDialogChange(open: boolean) {
    setDeleteOpen(open);
    if (!open) {
      setConfirmText("");
      setDeleteError(null);
      setNeedsReauth(false);
    }
  }

  if (authStatus === "loading") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardContent>
            <p role="status" className="text-sm text-muted-foreground">
              Loading your account...
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md py-8">
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-2xl font-bold">Account</CardTitle>
            <CardDescription>
              Sign in to manage your profile, active sessions, and account data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/signin" className={buttonVariants({ variant: "primary" })}>
              Go to sign in
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const otherSessions = sessions.filter(
    (s) => Boolean(s.token) && s.token !== currentToken,
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
            Account
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage your profile, active devices, and exported data.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={signingOut}
          aria-busy={signingOut}
          onClick={() => void handleSignOut()}
        >
          {signingOut ? "Signing out..." : "Sign out"}
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl font-semibold">Profile</CardTitle>
          <CardDescription>Your name and email on this account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar size="lg">
              {session.user.image ? (
                <AvatarImage src={session.user.image} alt={session.user.name} />
              ) : null}
              <AvatarFallback className="bg-secondary font-sub text-sm font-bold text-secondary-foreground">
                {session.user.initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{session.user.name}</p>
              <p className="truncate text-sm text-muted-foreground">{session.user.email}</p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveName(e)} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="account-name">Name</Label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  id="account-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? "account-name-error" : undefined}
                  disabled={savingName}
                />
                <Button type="submit" disabled={savingName} aria-busy={savingName}>
                  {savingName ? "Saving..." : "Save"}
                </Button>
              </div>
            </div>
            {nameError ? (
              <p id="account-name-error" role="alert" className="text-sm text-destructive">
                {nameError}
              </p>
            ) : null}
            {nameSuccess ? (
              <p role="status" className="text-sm text-status-confirmed">
                {nameSuccess}
              </p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl font-semibold">
            Active sessions
          </CardTitle>
          <CardDescription>
            Devices currently signed in to your account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {sessionsLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Loading sessions...
            </p>
          ) : sessionsError ? (
            <p role="alert" className="text-sm text-destructive">
              {sessionsError}
            </p>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active sessions found.</p>
          ) : (
            <ul className="divide-y divide-border">
              {sessions.map((item, index) => {
                const isCurrent = Boolean(
                  item.token && currentToken && item.token === currentToken,
                );
                const key = item.id ?? item.token ?? String(index);
                return (
                  <li
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {formatDevice(item.userAgent)}
                        </span>
                        {isCurrent ? <Badge variant="secondary">This device</Badge> : null}
                      </div>
                      <p className="text-sm text-muted-foreground tabular-nums">
                        Signed in {formatDate(item.createdAt)}
                      </p>
                    </div>
                    {!isCurrent && item.token ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={revokingToken === item.token}
                        aria-busy={revokingToken === item.token}
                        onClick={() => void handleRevokeSession(item.token as string)}
                      >
                        {revokingToken === item.token ? "Revoking..." : "Revoke"}
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {sessionActionError ? (
            <p role="alert" className="text-sm text-destructive">
              {sessionActionError}
            </p>
          ) : null}

          {otherSessions.length > 0 ? (
            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={revokingOthers}
                aria-busy={revokingOthers}
                onClick={() => void handleRevokeOtherSessions()}
              >
                {revokingOthers
                  ? "Signing out of other devices..."
                  : "Sign out of all other devices"}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl font-semibold">Data</CardTitle>
          <CardDescription>
            Your briefs live in this browser, not on our servers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <a
            href="/api/account/export"
            download="briefready-account.json"
            className={buttonVariants({ variant: "outline" })}
          >
            Download my data
          </a>
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="font-display text-xl font-semibold text-destructive">
            Danger zone
          </CardTitle>
          <CardDescription>
            Permanently delete your account and clear local BriefReady data in this browser.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            onClick={() => handleDeleteDialogChange(true)}
          >
            Delete account
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onOpenChange={handleDeleteDialogChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              Delete account?
            </DialogTitle>
            <DialogDescription>
              This permanently deletes your account and clears all BriefReady data saved in this browser. Type DELETE to confirm.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="delete-confirm-input">Type DELETE to confirm</Label>
              <Input
                id="delete-confirm-input"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoComplete="off"
                disabled={deleting}
              />
            </div>

            {deleteError ? (
              <div role="alert" className="space-y-2 text-sm text-destructive">
                <p>{deleteError}</p>
                {needsReauth ? (
                  <Link
                    href="/signin"
                    className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                  >
                    Sign in again
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => handleDeleteDialogChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={confirmText !== "DELETE" || deleting}
              aria-busy={deleting}
              onClick={() => void handleDeleteAccount()}
            >
              {deleting ? "Deleting..." : "Confirm delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
