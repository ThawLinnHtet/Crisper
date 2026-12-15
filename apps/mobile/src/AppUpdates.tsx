import React, { useState } from "react";
import * as Updates from "expo-updates";
import { Button, Card, T } from "@crisper/ui";

// Testers can identify an update even when reporting a sign-in problem.
export function PreviewVersion() {
  if (!Updates.isEnabled || Updates.channel !== "preview") return null;
  return (
    <T kind="caption" muted>
      Version {Updates.runtimeVersion}
      {!Updates.isEmbeddedLaunch && Updates.updateId
        ? " · Update " + Updates.updateId.slice(0, 8)
        : ""}
    </T>
  );
}

export function AppUpdates() {
  const state = Updates.useUpdates();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const busy =
    working ||
    state.isStartupProcedureRunning ||
    state.isChecking ||
    state.isDownloading ||
    state.isRestarting;

  async function check() {
    if (busy) return;
    setWorking(true);
    setMessage("");
    try {
      if (state.isUpdatePending) {
        await Updates.reloadAsync();
        return;
      }
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable || result.isRollBackToEmbedded) {
        await Updates.fetchUpdateAsync();
      } else {
        setMessage("You’re up to date.");
      }
    } catch {
      setMessage(
        state.isUpdatePending
          ? "Close and reopen Crisper to finish updating."
          : "Couldn’t update. Check your connection and try again.",
      );
    } finally {
      setWorking(false);
    }
  }
  return (
    <Card>
      <T kind="heading">App updates</T>
      <PreviewVersion />
      <T muted>
        {message ||
          (state.isUpdatePending
            ? "An update is ready. Restart now or apply it next time you open Crisper."
            : state.isDownloading
              ? "Downloading an update…"
              : busy
                ? "Checking for updates…"
                : "Crisper checks for updates when it opens.")}
      </T>
      <Button variant="secondary" busy={busy} onPress={check}>
        {state.isUpdatePending ? "Restart to update" : "Check for updates"}
      </Button>
    </Card>
  );
}
