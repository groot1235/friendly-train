"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import {
  addExclusionsAction,
  deleteExclusionAction,
} from "@/app/(app)/settings/exclusions/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

export interface SerializedExclusion {
  id: string;
  type: "email" | "domain";
  value: string;
  reason: string | null;
  createdAt: string;
}

export function ExclusionsManager({
  initialExclusions,
}: {
  initialExclusions: SerializedExclusion[];
}) {
  const [rawInput, setRawInput] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [removingId, setRemovingId] = React.useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    startTransition(async () => {
      const result = await addExclusionsAction({
        rawInput,
        reason: reason.trim() || undefined,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      const parts = [
        `Added ${result.insertedCount} exclusion${result.insertedCount === 1 ? "" : "s"}.`,
      ];
      if (result.skippedCount > 0) {
        parts.push(`${result.skippedCount} already existed.`);
      }
      if (result.invalid.length > 0) {
        parts.push(
          `Skipped invalid: ${result.invalid.slice(0, 3).join(", ")}${
            result.invalid.length > 3 ? "…" : ""
          }`,
        );
      }

      setNotice(parts.join(" "));
      setRawInput("");
      setReason("");
    });
  };

  const handleDelete = (exclusionId: string) => {
    setError(null);
    setNotice(null);
    setRemovingId(exclusionId);

    startTransition(async () => {
      const result = await deleteExclusionAction({ exclusionId });
      setRemovingId(null);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setNotice("Exclusion removed.");
    });
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[2fr_3fr]">
      <Card className="border border-border bg-card ring-0">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">
            Add exclusions
          </CardTitle>
          <CardDescription>
            Paste emails or domains separated by commas or new lines. URLs are
            automatically normalized (strips https://, www., and paths).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="exclusions-input">Emails or domains</Label>
              <Textarea
                id="exclusions-input"
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder={
                  "competitor.com\nhttps://www.existing-client.io/about\ndo-not-email@acme.com"
                }
                className="min-h-28 font-mono text-xs"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="exclusions-reason">Reason (optional)</Label>
              <Input
                id="exclusions-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Existing customer, competitor, opted out"
                maxLength={200}
              />
            </div>

            {error && (
              <p className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-300">
                {error}
              </p>
            )}

            {notice && (
              <p className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                {notice}
              </p>
            )}

            <Button type="submit" disabled={isPending}>
              {isPending && !removingId ? "Saving..." : "Save exclusions"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border border-border bg-card ring-0">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-sm font-semibold">
            Active exclusions ({initialExclusions.length})
          </CardTitle>
          <CardDescription>
            Matching emails and domains are dropped automatically whenever you
            upload a CSV.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {initialExclusions.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              No exclusions yet. Add an email or domain to skip it during imports.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="px-5">Type</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="px-5 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {initialExclusions.map((item) => (
                  <TableRow key={item.id} className="border-border">
                    <TableCell className="px-5">
                      <Badge variant="outline" className="capitalize">
                        {item.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-foreground">
                      {item.value}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.reason || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="px-5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={removingId === item.id}
                        onClick={() => handleDelete(item.id)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
