import React, { useState } from "react";
import { Linking } from "react-native";
import { Card, T, Button, Field, useMotion } from "@crisper/ui";
import { report } from "./api";
import { refreshReminders, reminderStatus } from "./localReminders";
import { parseTime } from "./reminderPlan";

export function ReminderCard({ owner }: { owner: string }) {
  const status = reminderStatus();
  const { notify } = useMotion();
  const [draft, setDraft] = useState<string>();
  const [busy, setBusy] = useState(false);
  const time = status.owner === owner ? status.time : null;
  const reviewing = status.owner === owner && !!status.review;
  async function toggleReview() {
    setBusy(true);
    try {
      await refreshReminders({ owner, review: !reviewing });
      notify(reviewing ? "Weekly review off" : "Weekly review enabled");
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const value = draft ?? time ?? "18:00";
  async function save(disable = false) {
    const parsed = parseTime(value);
    if (!disable && !parsed)
      return report(Error("Enter a 24-hour time like 18:30 or 1830."));
    setBusy(true);
    try {
      await refreshReminders({ owner, time: disable ? null : parsed });
      setDraft(undefined);
      notify(disable ? "Expiry reminders off" : "Reminder time saved");
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Card>
        <T kind="heading">Expiry reminders</T>
        <T>
          {time
            ? status.error
              ? "Paused"
              : "Around " + time + " · Local time"
            : "Off"}
        </T>
        <T muted>
          One reminder on this phone when items expire today or in the next two
          days. Tap it for recipe ideas.
        </T>
        {time && !status.error && (
          <T kind="caption" muted>
            {status.next
              ? "Next reminder · " +
                new Date(status.next).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "No upcoming reminders for your pantry."}
          </T>
        )}
        {status.owner === owner && !!status.error && (
          <>
            <T muted>{status.error}</T>
            <Button
              variant="secondary"
              onPress={() => Linking.openSettings().catch(report)}
            >
              Open settings
            </Button>
          </>
        )}
        <Field
          label="Reminder time (24-hour)"
          value={value}
          placeholder="18:00"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          onChangeText={setDraft}
        />
        <Button busy={busy} onPress={() => void save()}>
          {time ? "Save reminder time" : "Enable reminders"}
        </Button>
        {!!time && (
          <Button busy={busy} variant="ghost" onPress={() => void save(true)}>
            Turn off expiry reminders
          </Button>
        )}
      </Card>
      <Card>
        <T kind="heading">Missing date review</T>
        <T>
          {reviewing
            ? status.error
              ? "Paused"
              : status.nextReview
                ? "Next review · " +
                  new Date(status.nextReview).toLocaleString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : "On · No missing dates"
            : "Off"}
        </T>
        <T muted>
          On Sundays at 10 AM, get a reminder on this phone if any pantry items
          have no date. Tap it to review their labels.
        </T>
        <Button
          variant="secondary"
          busy={busy}
          onPress={() => void toggleReview()}
        >
          {reviewing ? "Turn off weekly review" : "Enable weekly review"}
        </Button>
      </Card>
    </>
  );
}
