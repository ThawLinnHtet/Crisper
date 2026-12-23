import { getLanguage } from "@crisper/ui";
import React, { useState } from "react";
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesColumn, Award, ChevronRight } from "lucide-react-native";
import {
  Card,
  Sheet,
  Button,
  Tap,
  T,
  Row,
  Skeleton,
  useColors,
  Theme,
} from "@crisper/ui";
import { api, today } from "./api";
import { pantry } from "./pantryStore";

type Totals = { used: number; discarded: number };
type Period = Totals & {
  previous: Totals;
  history: (Totals & { date: string })[];
  frequent: { name: string; count: number }[];
};
type Report = {
  week: Period;
  month: Period;
  lifetimeUsed: number;
  undated: number;
};

function shortDate(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString(
    getLanguage() === "my" ? "my-MM" : "en-GB",
    {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    },
  );
}
function Activity({ period: p }: { period: Period }) {
  const c = useColors();
  const { dark } = React.useContext(Theme);
  const [selected, setSelected] = useState<number>();
  const days = p.history.length;
  const span = days === 7 ? 1 : 5;
  const groups = Array.from({ length: days / span }, (_, i) => {
    const part = p.history.slice(i * span, i * span + span);
    const first = part[0].date,
      last = part[span - 1].date;
    const label =
      span === 1
        ? shortDate(first)
        : shortDate(first) + " – " + shortDate(last);
    const tick =
      span === 1
        ? new Date(first + "T12:00:00Z").toLocaleDateString(
            getLanguage() === "my" ? "my-MM" : "en-GB",
            {
              weekday: "short",
              timeZone: "UTC",
            },
          )
        : first.slice(-2);
    return {
      label,
      tick,
      used: part.reduce((n, d) => n + d.used, 0),
      discarded: part.reduce((n, d) => n + d.discarded, 0),
    };
  });
  const max = Math.max(1, ...groups.map((g) => g.used + g.discarded));
  const total = p.used + p.discarded;
  const focus = selected === undefined ? undefined : groups[selected];
  const delta = p.discarded - p.previous.discarded;
  return (
    <>
      <Card
        style={{
          backgroundColor: dark ? c.surfaceRaised : c.tab.pillBg,
          gap: 8,
        }}
      >
        <T kind="label" style={{ color: c.text }}>
          {shortDate(p.history[0].date)} – {shortDate(p.history[days - 1].date)}
        </T>
        {total ? (
          <>
            <T kind="display">{Math.round((p.used * 100) / total)}% used</T>
            <Row style={{ flexWrap: "wrap" }}>
              <Row style={{ gap: 6 }}>
                <View
                  style={{
                    backgroundColor: c.primary,
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                  }}
                />
                <T kind="label">{p.used} used</T>
              </Row>
              <Row style={{ gap: 6 }}>
                <View
                  style={{
                    backgroundColor: c.accent,
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                  }}
                />
                <T kind="label">{p.discarded} discarded</T>
              </Row>
            </Row>
            <Row style={{ gap: 2, alignItems: "flex-end" }}>
              {groups.map((g, i) => (
                <View key={i} style={{ flex: 1 }}>
                  <Tap
                    label={
                      g.label +
                      ", " +
                      g.used +
                      " used, " +
                      g.discarded +
                      " discarded"
                    }
                    onPress={() => setSelected(selected === i ? undefined : i)}
                    selected={selected === i}
                    style={{
                      minWidth: 0,
                      alignItems: "center",
                      gap: 4,
                      opacity: focus && selected !== i ? 0.55 : 1,
                    }}
                  >
                    <View
                      style={{
                        height: 108,
                        justifyContent: "flex-end",
                        width: "64%",
                      }}
                    >
                      <View
                        style={{
                          overflow: "hidden",
                          borderRadius: 6,
                          backgroundColor: c.border,
                          minHeight: 2,
                        }}
                      >
                        <View
                          style={{
                            height: (104 * g.discarded) / max,
                            backgroundColor: c.accent,
                          }}
                        />
                        <View
                          style={{
                            height: (104 * g.used) / max,
                            backgroundColor: c.primary,
                          }}
                        />
                      </View>
                    </View>
                    <T kind="caption" muted>
                      {g.tick}
                    </T>
                  </Tap>
                </View>
              ))}
            </Row>
            <T kind="caption" muted>
              {focus
                ? focus.label +
                  " · " +
                  focus.used +
                  " used · " +
                  focus.discarded +
                  " discarded"
                : span === 1
                  ? "Tap a day for details."
                  : "Tap a bar for five days starting on the date shown."}
            </T>
          </>
        ) : (
          <>
            <T kind="heading">No entries yet</T>
            <T muted>
              Mark items as used or discarded in your pantry to see your
              progress here.
            </T>
          </>
        )}
        {!!(p.previous.used + p.previous.discarded) && (
          <T kind="label">
            {delta === 0
              ? "No change in discards"
              : Math.abs(delta) +
                (delta < 0 ? " fewer" : " more") +
                " discarded"}{" "}
            compared with the previous {days} days
          </T>
        )}
      </Card>
      {!!p.frequent.length && (
        <Card>
          <T kind="heading">Discarded more than once</T>
          {p.frequent.map((row) => (
            <Row key={row.name} style={{ justifyContent: "space-between" }}>
              <T style={{ flex: 1, textTransform: "capitalize" }}>{row.name}</T>
              <T kind="label">{row.count} times</T>
            </Row>
          ))}
          <T muted kind="caption">
            Try a smaller amount next time or plan a meal around it.
          </T>
        </Card>
      )}
    </>
  );
}

function Dashboard({ close }: { close: () => void }) {
  const c = useColors();
  const [period, setPeriod] = useState<"week" | "month">("week");
  const { owner, writes, offline } = pantry();
  const query = useQuery({
    queryKey: ["insights", owner, today()],
    queryFn: () => api<Report>("/pantry/insights"),
    staleTime: 0,
  });
  const report = query.data;
  const used = report?.lifetimeUsed ?? 0;
  const goals = [1, 5, 10, 25, 50, 100];
  const goal =
    goals.find((n) => n > used) ?? (Math.floor(used / 100) + 1) * 100;
  return (
    <Sheet title="Pantry insights" close={close}>
      <Row style={{ gap: 8 }}>
        {(["week", "month"] as const).map((k) => (
          <View style={{ flex: 1 }} key={k}>
            <Tap
              selected={period === k}
              onPress={() => setPeriod(k)}
              style={{
                alignItems: "center",
                borderRadius: 24,
                backgroundColor: period === k ? c.primary : c.bg,
              }}
            >
              <T
                kind="label"
                style={{ color: period === k ? c.onPrimary : c.text }}
              >
                {k === "week" ? "Last 7 days" : "Last 30 days"}
              </T>
            </Tap>
          </View>
        ))}
      </Row>
      {(offline || writes.length > 0 || query.isError) && (
        <T muted kind="caption">
          Only synced changes appear here. Recent changes may be missing.
        </T>
      )}
      {query.isLoading ? (
        <Skeleton rows={3} />
      ) : report ? (
        <>
          <Activity key={period} period={report[period]} />
          <Card style={{ gap: 8 }}>
            <Row>
              <Award color={c.primary} size={24} />
              <T kind="heading" style={{ flex: 1 }}>
                {used === 0
                  ? "First step"
                  : used === 1
                    ? "First item used"
                    : used + " entries used so far"}
              </T>
            </Row>
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: c.border,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: c.primary,
                  width: `${(100 * used) / goal}%`,
                }}
              />
            </View>
            <T muted kind="caption">
              {goal - used} to go until you reach {goal} used.
            </T>
          </Card>
          <T muted kind="caption">
            Each pantry entry counts once, regardless of quantity. Deleting an
            entry doesn’t count as discarding it.
            {report.undated
              ? " Older entries without dates count toward lifetime totals only."
              : ""}
          </T>
        </>
      ) : null}
      {query.isError && (
        <Button onPress={() => void query.refetch()}>Retry insights</Button>
      )}
    </Sheet>
  );
}
export function Insights() {
  const [open, setOpen] = useState(false);
  const c = useColors();
  return (
    <>
      <Tap
        label="Pantry insights"
        onPress={() => setOpen(true)}
        style={{
          paddingHorizontal: 12,
          borderRadius: 24,
          backgroundColor: c.tab.pillBg,
        }}
      >
        <Row style={{ gap: 6 }}>
          <ChartNoAxesColumn size={18} color={c.tab.pillFg} />
          <T kind="label" style={{ color: c.tab.pillFg }}>
            Insights
          </T>
          <ChevronRight color={c.tab.pillFg} size={14} />
        </Row>
      </Tap>
      {open && <Dashboard close={() => setOpen(false)} />}
    </>
  );
}
