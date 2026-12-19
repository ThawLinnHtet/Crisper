import React, { useEffect, useState } from "react";
import { View, AppState, Linking } from "react-native";
import { Minus, Plus, Timer } from "lucide-react-native";
import {
  Button,
  Card,
  Chip,
  Field,
  Row,
  T,
  Tap,
  useColors,
  useMotion,
} from "@crisper/ui";
import { account, Item, Recipe, report } from "./api";
import { setCookingAlarm, AlarmStatus } from "./cookingAlarm";
import { clockText, secondsLeft, stepMinutes, portion } from "./cookSession";

function StepTimer({
  step,
  title,
  number,
}: {
  step: string;
  title: string;
  number: number;
}) {
  const c = useColors(),
    { notify, pulse } = useMotion();
  const preset = stepMinutes(step);
  const [length, setLength] = useState((preset ?? 5) * 60);
  const [remaining, setRemaining] = useState(length);
  const [end, setEnd] = useState<number>();
  const [alarm, setAlarm] = useState<AlarmStatus>("pending");
  const owner = account((s) => s.session?.user.id);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!end || !owner) return;
    let current = true;
    setAlarm("pending");
    void setCookingAlarm({ deadline: end, title, step: number, owner }).then(
      (status) => {
        if (current) setAlarm(status);
      },
    );
    return () => {
      current = false;
      void setCookingAlarm();
    };
  }, [end, title, number, owner, retry]);
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      if (
        AppState.currentState === "background" ||
        AppState.currentState === "inactive"
      )
        return;
      const left = secondsLeft(end, Date.now());
      setRemaining(left);
      if (!left) {
        clearInterval(interval);
        setEnd(undefined);
        pulse("medium");
        notify("Timer finished");
      }
    };
    const interval = setInterval(tick, 300);
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        tick();
        if (alarm === "denied" && end > Date.now()) setRetry((i) => i + 1);
      }
    });
    return () => {
      clearInterval(interval);
      foreground.remove();
    };
  }, [end, notify, pulse, alarm]);
  function adjust(by: number) {
    const value = end ? secondsLeft(end, Date.now()) : remaining;
    if (by < 0 && value <= 30) return;
    const next = Math.min(10800, Math.max(end ? 1 : 30, value + by));
    if (remaining === length || !remaining) setLength(next);
    setRemaining(next);
    if (end) setEnd(Date.now() + 1000 * next);
  }
  return (
    <Card style={{ gap: 6 }}>
      <Row>
        <Timer color={c.primary} size={18} />
        <T kind="label">
          {!remaining ? "Time’s up" : preset ? "Step timer" : "Custom timer"}
        </T>
      </Row>
      <Row style={{ justifyContent: "space-between" }}>
        <Tap
          label="Subtract 30 seconds"
          onPress={() => adjust(-30)}
          style={{ alignItems: "center" }}
        >
          <Minus color={c.text} />
        </Tap>
        <T kind="display" style={{ fontVariant: ["tabular-nums"] }}>
          {clockText(remaining)}
        </T>
        <Tap
          label="Add 30 seconds"
          onPress={() => adjust(30)}
          style={{ alignItems: "center" }}
        >
          <Plus color={c.text} />
        </Tap>
      </Row>
      <Row>
        <View style={{ flex: 1 }}>
          <Button
            variant="secondary"
            onPress={() => {
              setEnd(undefined);
              setRemaining(length);
            }}
          >
            Reset
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            onPress={() => {
              if (end) {
                setRemaining(secondsLeft(end, Date.now()));
                setEnd(undefined);
              } else {
                setRemaining(remaining || length);
                setEnd(Date.now() + (remaining || length) * 1000);
              }
            }}
          >
            {end
              ? "Pause"
              : remaining && remaining !== length
                ? "Resume"
                : "Start timer"}
          </Button>
        </View>
      </Row>
      <T muted kind="caption">
        {!end
          ? "Adjust by 30 seconds. Leaving this step stops the timer."
          : alarm === "scheduled"
            ? "Alert set. You can lock your phone. Your device may delay alerts. Leaving this step cancels it."
            : alarm === "pending"
              ? "Setting up the timer alert…"
              : alarm === "denied"
                ? "Notifications are off. Keep this step visible or allow cooking alerts in Settings."
                : "Background alerts unavailable. Keep this step visible."}
      </T>
      {!!end && alarm === "denied" && (
        <Button
          variant="secondary"
          onPress={() => Linking.openSettings().catch(report)}
        >
          Open settings
        </Button>
      )}
    </Card>
  );
}

export function Guide({
  recipe,
  have,
  need,
  finish,
  back,
}: {
  recipe: Recipe;
  have: Item[];
  need: string[];
  finish: () => void;
  back: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState<string[]>([]);
  const c = useColors();
  const last = index === recipe.steps.length - 1;
  const ingredients = [...new Set([...have.map((i) => i.name), ...need])];
  return (
    <>
      <Row style={{ gap: 5 }}>
        {recipe.steps.map((_, i) => (
          <View
            key={i}
            style={{
              height: 5,
              flex: 1,
              borderRadius: 4,
              backgroundColor: i <= index ? c.primary : c.border,
            }}
          />
        ))}
      </Row>
      <T kind="label" style={{ color: c.primary }}>
        Step {index + 1} of {recipe.steps.length} · Serves {recipe.servings}
      </T>
      <T kind="title">{recipe.steps[index]}</T>
      <Row>
        <View style={{ flex: 1 }}>
          <Button
            variant="secondary"
            onPress={() => (index ? setIndex(index - 1) : back())}
          >
            {index ? "Previous" : "Recipe"}
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            variant="accent"
            onPress={() => (last ? finish() : setIndex(index + 1))}
          >
            {last ? "Finish cooking" : "Next step"}
          </Button>
        </View>
      </Row>
      <StepTimer
        key={index}
        step={recipe.steps[index]}
        title={recipe.title}
        number={index + 1}
      />
      <T kind="heading">
        Prep checklist · {ready.length}/{ingredients.length}
      </T>
      <T muted kind="caption">
        Check ingredients as you prepare them. Review pantry amounts after
        cooking.
      </T>
      <Row style={{ flexWrap: "wrap" }}>
        {ingredients.map((name) => (
          <Chip
            key={name}
            name={name}
            active={ready.includes(name)}
            onPress={() =>
              setReady(
                ready.includes(name)
                  ? ready.filter((n) => n !== name)
                  : [...ready, name],
              )
            }
          />
        ))}
      </Row>
    </>
  );
}

export function Usage({
  have,
  busy,
  save,
  close,
}: {
  have: Item[];
  busy: boolean;
  save: (items: NonNullable<ReturnType<typeof portion>>[]) => void;
  close: () => void;
}) {
  const [included, setIncluded] = useState(have.map((i) => i.id));
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const read = (i: Item) => amounts[i.id] ?? String(i.quantity ?? "");
  const entries = have
    .filter((i) => included.includes(i.id))
    .map((i) => portion(i, read(i)))
    .filter((i) => i !== undefined);
  return (
    <>
      <T muted>
        Choose what you used. Reduce the amount to keep the rest in your pantry.
      </T>
      {have.map((item) => {
        const { id, name, quantity, unit } = item;
        const active = included.includes(id),
          amount = portion(item, read(item));
        return (
          <Card key={id} style={{ gap: 6 }}>
            <Chip
              active={active}
              name={name}
              onPress={() =>
                !busy &&
                setIncluded(
                  active ? included.filter((n) => n !== id) : [...included, id],
                )
              }
            />
            {active && quantity != null && (
              <Field
                label={"Used out of " + quantity + " " + (unit ?? "")}
                keyboardType="decimal-pad"
                value={read(item)}
                editable={!busy}
                onChangeText={(value) =>
                  setAmounts((current) => ({ ...current, [id]: value }))
                }
              />
            )}
            <T muted kind="caption">
              {!active
                ? "Keep unchanged"
                : !amount
                  ? "Enter a positive amount up to " + quantity
                  : amount.used === quantity || quantity == null
                    ? "Mark whole entry as used"
                    : Number((quantity - amount.used!).toPrecision(12)) +
                      " " +
                      (unit ?? "") +
                      " left"}
            </T>
          </Card>
        );
      })}
      {!included.length ? (
        <Button onPress={close}>Finish without changes</Button>
      ) : entries.length === included.length ? (
        <Button busy={busy} onPress={() => save(entries)}>
          Update pantry
        </Button>
      ) : (
        <T muted>Check the amounts above to continue.</T>
      )}
    </>
  );
}
