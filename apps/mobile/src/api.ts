import * as Secure from "expo-secure-store";
import * as Crypto from "expo-crypto";
import * as Browser from "expo-web-browser";
import { Alert, Platform } from "react-native";
import { create } from "zustand";
import Storage from "@react-native-async-storage/async-storage";
export const base =
  process.env.EXPO_PUBLIC_API_URL ||
  "http://" +
    (Platform.OS === "android" ? "10.0.2.2" : "127.0.0.1") +
    ":3000/v1";
export type Profile = {
  id: string;
  name?: string;
  email: string;
  timezone: string;
  preferences: string[];
  notifyHour: number | null;
};
export type Session = { access: string; refresh: string; user: Profile };
export type Item = {
  name: string;
  id: string;
  quantity?: number | null;
  unit?: string | null;
  category: string;
  expiresAt: string;
  shelfLifeDays: number;
};
export type Recipe = {
  id: string;
  title: string;
  saved: boolean;
  steps: string[];
  tags: string[];
  coverage: number;
  need: string[];
  have: Item[];
  expiring: string[];
  timeMinutes: number;
  servings: number;
};
export type Shopping = { id: string; name: string; checked: boolean };
export const account = create<{ session: Session | null; ready: boolean }>(
  () => ({ session: null, ready: false }),
);
export const token = () => account.getState().session?.access;
export const timezone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const days = (date: string) =>
  Math.round((Date.parse(date) - Date.parse(today())) / 86400000);
export function report(e: unknown) {
  Alert.alert("Couldn't finish", e instanceof Error ? e.message : "Try again.");
}
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function remember(session: Session | null) {
  if (Platform.OS === "web") {
    if (session) sessionStorage.setItem("session", JSON.stringify(session));
    else sessionStorage.removeItem("session");
  } else if (session)
    await Secure.setItemAsync("session", JSON.stringify(session));
  else await Secure.deleteItemAsync("session");
  account.setState({ session, ready: true });
}
export async function restore() {
  try {
    const data =
      Platform.OS === "web"
        ? sessionStorage.getItem("session")
        : await Secure.getItemAsync("session");
    account.setState({ session: data ? JSON.parse(data) : null, ready: true });
  } catch {
    account.setState({ ready: true });
  }
}
let renewing: Promise<void> | null = null;
async function renew(session: Session) {
  try {
    const updated = await api<Session>(
      "/auth/refresh",
      "POST",
      { refresh: session.refresh },
      false,
    );
    if (account.getState().session?.refresh === session.refresh)
      await remember(updated);
  } catch (error) {
    if (
      error instanceof Failure &&
      error.status === 401 &&
      account.getState().session?.refresh === session.refresh
    )
      await remember(null);
    throw error;
  }
}
export async function api<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  auth = true,
  retry = true,
): Promise<T> {
  const session = account.getState().session;
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 30000);
  const image = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      signal: controller.signal,
      headers: {
        "Content-Type": image ? "image/jpeg" : "application/json",
        ...(auth && session
          ? { Authorization: "Bearer " + session.access }
          : {}),
      },
      body: image
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
    });
  } catch {
    throw new Failure(0, "Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && auth && session && retry) {
    if (session.access === token())
      await (renewing ??= renew(session).finally(() => (renewing = null)));
    if (session.user.id !== account.getState().session?.user.id)
      throw new Failure(401, "Sign in again.");
    return api(path, method, body, true, false);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok)
    throw new Failure(res.status, json?.message || "Try again in a moment.");
  return json;
}
export async function signIn(
  mode: string,
  email: string,
  password: string,
  register: boolean,
) {
  let session: Session;
  if (mode === "neon") {
    const verifier =
      Crypto.randomUUID().replaceAll("-", "") +
      Crypto.randomUUID().replaceAll("-", "");
    const challenge = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      verifier,
    );
    const result = await Browser.openAuthSessionAsync(
      base + "/auth/browser?challenge=" + challenge,
      "crisper://auth",
    );
    if (result.type !== "success") return;
    const code = new URL(result.url).searchParams.get("code");
    session = await api<Session>(
      "/auth/exchange",
      "POST",
      { code, verifier },
      false,
    );
  } else
    session = await api<Session>(
      register ? "/auth/register" : "/auth/login",
      "POST",
      { email: email.trim(), password },
      false,
    );
  await remember(session);
}
export async function profile(data: Partial<Profile>) {
  const user = await api<Profile>("/me", "PATCH", data);
  const session = account.getState().session;
  if (session?.user.id === user.id) await remember({ ...session, user });
}
export async function exitAccount(remove = false) {
  const session = account.getState().session;
  if (!session) return;
  if (remove) await api("/me", "DELETE");
  else {
    const device = await Storage.getItem("push");
    if (device) await api("/devices/" + encodeURIComponent(device), "DELETE");
    await api("/auth/logout", "POST", { refresh: session.refresh }, false);
  }
  await Storage.removeItem("push");
  if (remove) await Storage.removeItem("pantry-" + session.user.id);
  await remember(null);
}
