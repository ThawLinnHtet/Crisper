import { useSyncExternalStore } from "react";
import { burmeseName, dishes } from "@crisper/food";
import { messages } from "./my";
import { cookingSteps } from "./legacy";

export type Language = "en" | "my";
let language: Language = "en";
const listeners = new Set<() => void>();
export const getLanguage = () => language;
export function setLanguage(next: Language) {
  if (language === next) return;
  language = next;
  for (const notify of listeners) notify();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const useLanguage = () =>
  useSyncExternalStore(subscribe, getLanguage, getLanguage);

const translations = new Map(
  Object.entries({
    ...messages,
    ...cookingSteps,
    Version: "ဗားရှင်း",
    "% match": "% ကိုက်ညီမှု",
    "before swaps": "မလဲလှယ်မီ",
    "/21 planned": "/21 စီစဉ်ပြီး",
    left: "ကျန်",
    for: "အစား",
    used: "သုံးပြီး",
    discarded: "စွန့်ပစ်ပြီး",
    times: "ကြိမ်",
    days: "ရက်",
    "entries used so far": "မျိုး သုံးပြီးပြီ",
    "Couldn't finish": "မပြီးမြောက်ပါ",
    "Try again.": "ထပ်စမ်းပါ။",
    more: "ပိုများ",
    fewer: "ပိုနည်း",
    "compared with the previous": "ယခင်ကာလနှင့် နှိုင်းယှဉ်ထားသည်",
    item: "မျိုး",
    items: "မျိုး",
    "expiring soon": "မျိုး သက်တမ်းကုန်တော့မည်",
    min: "မိနစ်",
    Serves: "လူဦးရေ",
    of: "/",
    missing: "လိုနေသည်",
    "Serving example · Photo credit": "ပုံနမူနာ · ဓာတ်ပုံရှင်",
    "Cropped to fit": "ပုံကို ဖြတ်ထားသည်",
    "Saved on this device": "ဤဖုန်းတွင် သိမ်းထားသည်",
    pending: "စောင့်နေသည်",
    Close: "ပိတ်ရန်",
    Back: "ပြန်သွားရန်",
    Done: "ပြီးပြီ",
    "Dismiss message": "စာပိတ်ရန်",
    "Skip for now": "နောက်မှလုပ်မည်",
    "Try again later": "နောက်မှ ထပ်စမ်းပါ",
    "Allow notifications in Settings to receive reminders.":
      "သတိပေးချက်ရရန် ဖုန်းဆက်တင်တွင် အသိပေးချက်များကို ခွင့်ပြုပါ။",
    "Couldn’t update reminders. Check notification permissions and try again.":
      "သတိပေးချက်များ ပြင်မရပါ။ အသိပေးခွင့် စစ်ပြီး ထပ်စမ်းပါ။",
  }),
);
for (const dish of dishes) {
  translations.set(dish.title, dish.myTitle);
  dish.steps.forEach((step, i) => translations.set(step, dish.mySteps[i]));
}
const kinds = Object.entries({
  omelette: "ကြက်ဥကြော်",
  "fried rice": "ထမင်းကြော်",
  toast: "ပေါင်မုန့်ကင်",
  soup: "ဟင်းချို",
  "chopped salad": "အသုပ်",
  pasta: "ပါစတာ",
  smoothie: "ဖျော်ရည်",
  "chickpea skillet": "ကုလားပဲကြော်",
  "tofu stir-fry": "တိုဟူးကြော်",
  wraps: "အလိပ်",
});
function translatePart(value: string): string {
  const exact = translations.get(value);
  if (exact) return exact;
  const food = burmeseName(value);
  if (food !== value) return food;
  for (const [kind, label] of kinds) {
    if (value.endsWith(" " + kind)) {
      const first = value.slice(0, -kind.length - 1);
      if (burmeseName(first) !== first) return burmeseName(first) + " " + label;
    }
  }
  if (value.includes(" instead of "))
    return value.split(" instead of ").reverse().map(myText).join(" အစား ");
  if (value.includes(" and ")) {
    const parts = value.split(" and ");
    if (parts.some((part) => burmeseName(part) !== part))
      return parts.map(myText).join(" နှင့် ");
  }
  for (const sep of ["·", ", "]) {
    if (value.includes(sep)) return value.split(sep).map(myText).join(sep);
  }
  const within = value.match(/^Use within (\d+) days$/);
  if (within) return within[1] + " ရက်အတွင်း သုံးပါ";
  const expired = value.match(/^Expired (\d+)d ago$/);
  if (expired) return expired[1] + " ရက်က သက်တမ်းကုန်ပြီ";
  if (value.endsWith(" added to pantry"))
    return burmeseName(value.slice(0, -16)) + " ကို ထည့်ပြီးပြီ";
  const count = value.match(/^(\d+(?:\.\d+)?) ([^\d].*)$/);
  if (count) return count[1] + " " + myText(count[2]);
  if (value.startsWith("Synced ")) return messages.Synced + value.slice(6);
  if (/^\d+d$/.test(value)) return value.slice(0, -1) + "ရက်";
  return value;
}
export function myText(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return value;
  return value.replace(trimmed, () => translatePart(trimmed));
}
export const tr = (value: string) =>
  language === "my" ? myText(value) : value;
export function scriptStyle(text: string, size: number) {
  if (!/[\u1000-\u109f]/.test(text)) return;
  const fontSize = size > 20 ? Math.round(size * 0.84) : size;
  return {
    fontFamily: "NotoSansMyanmar_400Regular",
    fontSize,
    lineHeight: Math.ceil(fontSize * 1.9),
  };
}
