import type { Item } from "./api";
import { asciiDigits } from "@crisper/food";

export function stepMinutes(step: string) {
  const match = step.match(
    /\b(\d{1,3}|one|two|three|four|five|ten)\s+min(?:utes?|s)?\b/i,
  );
  if (!match) return;
  const words: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    ten: 10,
  };
  const value = words[match[1].toLowerCase()] ?? Number(match[1]);
  if (value > 0 && value <= 180) return value;
}
export const secondsLeft = (deadline: number, now: number) =>
  Math.max(0, Math.ceil((deadline - now) / 1000));
export function clockText(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function portion(item: Item, value: string) {
  value = asciiDigits(value);
  const { id, name, quantity = null, unit = null, expiresAt } = item;
  if (quantity === null)
    return { id, name, unit, quantity, expiresAt, used: null };
  const used = Number(value.replace(",", "."));
  if (
    !/^(?:\d+([.,]\d+)?|[.,]\d+)$/.test(value) ||
    !Number.isFinite(used) ||
    used <= 0 ||
    used > quantity
  )
    return;
  return { id, name, unit, expiresAt, quantity, used };
}
