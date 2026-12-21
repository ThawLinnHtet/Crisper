import React, { useState } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Card, Chip, Row, Sheet, T, Tap, useMotion } from "@crisper/ui";
import { api, Item, report, Shopping } from "./api";
import { aisle } from "./aisles";
import { EditItem } from "./Pantry";
import { syncAfterMutation } from "./pantryStore";

export function Restock({
  entries,
  close,
}: {
  entries: Shopping[];
  close: () => void;
}) {
  const client = useQueryClient();
  const { notify } = useMotion();
  const [rows, setRows] = useState(() =>
    entries
      .filter((e) => e.checked)
      .slice(0, 50)
      .map(({ id, name, quantity, unit }) => ({
        originalName: name,
        selected: true,
        item: {
          id,
          name,
          quantity,
          unit,
          category: aisle(name),
          expiresAt: null,
          shelfLifeDays: null,
        } as Item,
      })),
  );
  const [editing, setEditing] = useState<Item>();
  const [busy, setBusy] = useState(false);
  const selected = rows.filter((r) => r.selected);
  async function move() {
    if (busy || !selected.length) return;
    setBusy(true);
    try {
      const { count } = await api<{ count: number }>(
        "/shopping/restock",
        "POST",
        {
          items: selected.map(({ originalName, item }) => ({
            originalName,
            ...item,
          })),
        },
      );
      notify(
        count === 1
          ? "1 item added to pantry"
          : count + " items added to pantry",
      );
      close();
    } catch (error) {
      report(error);
    } finally {
      // A lost response can still mean the transaction committed.
      void client.invalidateQueries({ queryKey: ["shopping"] });
      void client.invalidateQueries({ queryKey: ["recipes"] });
      await syncAfterMutation();
      setBusy(false);
    }
  }
  if (editing)
    return (
      <EditItem
        item={editing}
        close={() => setEditing(undefined)}
        review={(item) =>
          setRows(
            rows.map((r) =>
              r.item.id === item.id ? { ...r, item, selected: true } : r,
            ),
          )
        }
      />
    );
  return (
    <Sheet title="Restock pantry" close={close}>
      <T muted>
        Each purchase gets its own entry. Edit amounts and dates here, or leave
        them unknown. Unselected items stay in your basket.
      </T>
      {entries.filter((e) => e.checked).length > 50 && (
        <T>Reviewing the first 50 purchases.</T>
      )}
      {rows.map(({ item, selected }) => (
        <Card key={item.id} style={{ gap: 4 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Chip
                name={item.name}
                active={selected}
                onPress={() =>
                  !busy &&
                  setRows(
                    rows.map((row) =>
                      row.item.id === item.id
                        ? { ...row, selected: !selected }
                        : row,
                    ),
                  )
                }
              />
            </View>
            <Tap
              label={"Edit " + item.name}
              disabled={busy}
              onPress={() => setEditing(item)}
            >
              <T kind="label">Edit</T>
            </Tap>
          </Row>
          <T muted kind="caption">
            {[
              item.category,
              [item.quantity, item.unit].filter(Boolean).join(" "),
              item.expiresAt || "Date unknown",
            ]
              .filter(Boolean)
              .join(" · ")}
          </T>
        </Card>
      ))}
      {selected.length ? (
        <Button busy={busy} onPress={() => void move()}>
          {"Add to pantry · " + selected.length}
        </Button>
      ) : (
        <T muted>Select at least one purchase.</T>
      )}
    </Sheet>
  );
}
