"use client";

import * as React from "react";
import { CheckCircle2, KeyRound, Loader2, Trash2 } from "lucide-react";
import { cn } from "cn";
import {
  disconnectSmartleadKeyAction,
  saveSmartleadKeyAction,
  testSmartleadKeyAction,
} from "@/app/(app)/settings/integrations/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SmartleadSettings({
  initialConnected,
}: {
  initialConnected: boolean;
}) {
  const [connected, setConnected] = React.useState(initialConnected);
  const [apiKey, setApiKey] = React.useState("");
  const [maskedHint, setMaskedHint] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isTesting, setIsTesting] = React.useState(false);
  const [isDisconnecting, setIsDisconnecting] = React.useState(false);
  const [disconnectOpen, setDisconnectOpen] = React.useState(false);
  const [message, setMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setIsSaving(true);

    const result = await saveSmartleadKeyAction({ apiKey });
    setIsSaving(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    setConnected(true);
    setMaskedHint(result.maskedHint);
    setApiKey("");
    setMessage({
      type: "success",
      text: "Smartlead API key encrypted and saved.",
    });
  };

  const handleTest = async () => {
    setMessage(null);
    setIsTesting(true);

    const result = await testSmartleadKeyAction();
    setIsTesting(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    setMessage({
      type: "success",
      text: `Connection successful — found ${result.campaignCount} Smartlead campaign${result.campaignCount === 1 ? "" : "s"}.`,
    });
  };

  const handleDisconnect = async () => {
    setMessage(null);
    setIsDisconnecting(true);

    const result = await disconnectSmartleadKeyAction();
    setIsDisconnecting(false);
    setDisconnectOpen(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.error });
      return;
    }

    setConnected(false);
    setMaskedHint(null);
    setMessage({ type: "success", text: "Smartlead API key disconnected." });
  };

  return (
    <Card className="border border-border bg-card ring-0">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b border-border pb-4">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="size-4 text-muted-foreground" />
            Smartlead API Key
          </CardTitle>
          <CardDescription>
            Stored encrypted at rest with AES-256-GCM. Never sent back to the
            browser and used strictly to push leads you approve.
          </CardDescription>
        </div>

        <Badge
          variant="outline"
          className={cn(
            connected
              ? "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
              : "border-border bg-muted text-muted-foreground",
          )}
        >
          {connected ? "Connected" : "Not connected"}
        </Badge>
      </CardHeader>

      <CardContent className="pt-0">
        <form
          id="smartlead-key-form"
          onSubmit={handleSave}
          className="space-y-4"
        >
          {connected && maskedHint && (
            <p className="font-mono text-xs text-muted-foreground">
              Saved key: {maskedHint}
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="smartlead-api-key">
              {connected ? "Replace Smartlead API key" : "Smartlead API key"}
            </Label>
            <Input
              id="smartlead-api-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste your Smartlead API key..."
              autoComplete="off"
              required
            />
          </div>

          {message && (
            <p
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium",
                message.type === "error"
                  ? "border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-300"
                  : "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
              )}
            >
              {message.type === "success" && (
                <CheckCircle2 className="size-3.5 shrink-0" />
              )}
              <span>{message.text}</span>
            </p>
          )}
        </form>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/40 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            form="smartlead-key-form"
            disabled={isSaving || !apiKey.trim()}
          >
            {isSaving ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Saving...
              </>
            ) : connected ? (
              "Replace Key"
            ) : (
              "Save Key"
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!connected || isTesting}
            onClick={handleTest}
          >
            {isTesting ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Testing...
              </>
            ) : (
              "Test Connection"
            )}
          </Button>
        </div>

        {connected && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setDisconnectOpen(true)}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
            Disconnect
          </Button>
        )}
      </CardFooter>

      <AlertDialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Smartlead API key?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the encrypted key from your workspace. Existing
              campaigns, leads, drafts, and CSV exports are never affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDisconnecting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDisconnecting}
              onClick={() => void handleDisconnect()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {isDisconnecting ? "Disconnecting..." : "Disconnect"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
