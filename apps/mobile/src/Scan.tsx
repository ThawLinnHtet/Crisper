import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  View,
  Modal,
  ScrollView,
  StyleSheet,
  Linking,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { launchImageLibraryAsync } from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { randomUUID } from "expo-crypto";
import Storage from "@react-native-async-storage/async-storage";
import {
  alreadySeen,
  pendingReview,
  choices,
  Correction,
  learn,
  qualityWarning,
} from "./scanReview";
import { aisle } from "./aisles";
import {
  Arrival,
  Detection,
  ScanFailure,
  Viewfinder,
  flightTime,
} from "./ScanMotion";
import {
  Camera,
  Check,
  CircleHelp,
  Pencil,
  Trash2,
  X,
  ZoomIn as Magnify,
} from "lucide-react-native";
import { io } from "socket.io-client";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import {
  Page,
  Button,
  Chip,
  Card,
  Row,
  T,
  Tap,
  useColors,
  useMotion,
  Mascot,
  duration,
  springs,
} from "@crisper/ui";
import { api, base, token, Item, report } from "./api";
import { EditItem } from "./Pantry";
import { Barcode } from "./Barcode";
import { InspectPhoto } from "./InspectPhoto";
import { pantry, syncAfterMutation } from "./pantryStore";
const reasons = {
  countCheck: "Check the count. Some items may be hidden.",
  receipt: "Check this purchase and amount before selecting.",
  overlap: "Two names for the same spot. Check which fits.",
  count: "Counts disagree. Add the amount if you know it.",
  duplicate: "Similar items grouped. Check the total.",
  size: "Verify the pack size on the label.",
  label: "Check the name against the package.",
  uncertain: "Maybe. Check the photo before adding.",
};
type Candidate = Pick<Item, "name" | "quantity" | "unit"> & {
  confidence: number;
  category?: string;
  box?: number[];
  needsReview?: boolean;
  suggestedExpiry?: string;
  expiryText?: string;
  labelText?: string;
  alternatives?: string[];
  reviewReason?: keyof typeof reasons;
};
type Found = Item &
  Pick<
    Candidate,
    "box" | "suggestedExpiry" | "expiryText" | "reviewReason" | "labelText"
  > & {
    selected: boolean;
    original?: string;
    alternatives?: string[];
    shelf: number;
    needsReview?: boolean;
  };
type Status = { status: string; result: Candidate[]; error?: string };
type Shelf = { id: string; uri: string; aspect: number };
type Pending = { uri: string; aspect: number; blob: Blob; warning: string };
function reviewHint(item: Found) {
  if (!item.needsReview) return "";
  return reasons[item.reviewReason ?? "uncertain"] ?? reasons.uncertain;
}
function reviewDetails(item: Found) {
  return [
    item.quantity
      ? [item.quantity, item.unit].filter(Boolean).join(" ")
      : "Count unknown",
    item.expiresAt || "Date unknown",
  ]
    .filter(Boolean)
    .join(" · ");
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export function Scan({
  close,
  done,
  manual,
  dateTarget,
  useDate,
}: {
  close: () => void;
} & (
  | {
      done: (ids: string[], destination: Page) => void;
      manual: () => void;
      dateTarget?: never;
      useDate?: never;
    }
  | {
      dateTarget: string;
      useDate: (date: string) => void;
      done?: never;
      manual?: never;
    }
)) {
  const camera = useRef<CameraView>(null),
    alive = useRef(true);
  const [perm, request] = useCameraPermissions();
  const c = useColors(),
    { reduced: reduce, pulse, notify } = useMotion();
  const [found, setFound] = useState<string[]>([]),
    [long, setLong] = useState(false);
  const confirmed = useRef<Item[]>([]);
  function finish(destination: Page = "Pantry") {
    if (!alive.current) return;
    alive.current = false;
    const ids = confirmed.current.map((i) => i.id);
    done?.(ids, destination);
    notify(
      ids.length === 1
        ? "1 item added to pantry"
        : ids.length + " items added to pantry",
    );
  }

  const [mode, setMode] = useState(useDate ? "Label" : "Photo");
  const barcode = mode === "Barcode",
    receipt = mode === "Receipt",
    closeUp = mode === "Label";
  const [stage, set] = useState<
    "camera" | "quality" | "upload" | "review" | "done" | "error"
  >("camera");
  const [photo, setPhoto] = useState(""),
    [shelves, setShelves] = useState<Shelf[]>([]),
    [active, setActive] = useState(0),
    [pending, setPending] = useState<Pending>(),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [demo, setDemo] = useState<boolean>();
  const [items, update] = useState<Found[]>([]),
    [edit, setEdit] = useState<number | null>(null);
  const [inspect, setInspect] = useState(false);
  const reviewList = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const stock = pantry((s) => s.items);
  const owner = pantry((s) => s.owner);
  const [history, setHistory] = useState<Correction[]>([]);
  const historyKey = "scan-corrections-" + owner;
  useEffect(() => {
    let current = true;
    setHistory([]);
    if (owner)
      void Storage.getItem(historyKey)
        .then((raw) => {
          if (current && raw) setHistory(JSON.parse(raw));
        })
        .catch(report);
    return () => {
      current = false;
    };
  }, [historyKey, owner]);
  function showShelf(index: number) {
    setPhoto(shelves[index].uri);
    setAspect(shelves[index].aspect);
    setActive(index);
    setReviewOnly(false);
    set("review");
    reviewList.current?.scrollTo({ y: 0, animated: false });
  }
  function patchItem(item: Found, patch: Partial<Found>) {
    update((rows) =>
      rows.map((row) => (row.id === item.id ? { ...row, ...patch } : row)),
    );
  }
  const [aspect, setAspect] = useState(1);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const width = Math.min(frame.width, frame.height * aspect),
    height = width / aspect;
  const selected = items.filter((i) => i.selected);
  const [reviewOnly, setReviewOnly] = useState(false);
  // Keep original indices so filtered rows still edit the correct photo.
  const checks = items.map((item, index) => {
    if (stage !== "review" || item.shelf !== active) return;
    const duplicate = alreadySeen(
      item.name,
      stock,
      items.filter((other, j) => j !== index && (j < index || other.selected)),
    );
    return { duplicate, pending: pendingReview(item, duplicate, history) };
  });
  const pendingCount = checks.filter((c) => c?.pending).length;
  useEffect(() => {
    if (!pendingCount) setReviewOnly(false);
  }, [pendingCount, active]);
  useEffect(() => {
    alive.current = true;
    api<{ demo: boolean }>("/auth/mode")
      .then((m) => setDemo(m.demo))
      .catch(() => setDemo(undefined));
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (stage !== "upload") {
      setLong(false);
      return;
    }
    const timer = setTimeout(() => setLong(true), duration.toast);
    return () => clearTimeout(timer);
  }, [stage]);
  async function start(gallery: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const source = gallery
        ? await launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 1,
          }).then((r) => r.assets?.[0])
        : await camera.current?.takePictureAsync();
      if (!source) return;
      if (!alive.current) return;
      setFound([]);
      pulse("medium");
      set("upload");
      setPhoto(source.uri);
      setMessage("Preparing your photo…");
      const { width, height } = source;
      const resize = (limit: number, compress: number) =>
        manipulateAsync(
          source.uri,
          Math.max(width, height) > limit
            ? [
                {
                  resize: width > height ? { width: limit } : { height: limit },
                },
              ]
            : [],
          { compress, format: SaveFormat.JPEG },
        );
      let result =
        closeUp || receipt
          ? await resize(2048, 0.92)
          : await resize(1600, 0.85);
      let blob = await (await fetch(result.uri)).blob();
      if (blob.size > 5242880) {
        result = await resize(1280, 0.76);
        blob = await (await fetch(result.uri)).blob();
      }
      setPhoto(result.uri);
      setAspect(result.width / result.height);
      if (blob.size > 5242880)
        throw Error("Photo is too large. Try another photo.");
      if (!alive.current) return;
      let warning = "";
      try {
        const thumb = await manipulateAsync(
          result.uri,
          [
            {
              resize:
                result.width > result.height ? { width: 224 } : { height: 224 },
            },
          ],
          { base64: true, compress: 0.95, format: SaveFormat.JPEG },
        );
        if (thumb.base64) warning = qualityWarning(thumb.base64);
      } catch {
        /* An unavailable thumbnail should never block scanning. */
      }
      const prepared = {
        uri: result.uri,
        aspect: result.width / result.height,
        blob,
        warning,
      };
      if (warning) {
        setPending(prepared);
        set("quality");
        return;
      }
      await upload(prepared);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Try another photo.");
      set("error");
    } finally {
      setBusy(false);
    }
  }
  async function upload({ uri, aspect, blob }: Pending) {
    if (!alive.current) return;
    setBusy(true);
    setPending(undefined);
    set("upload");
    setMessage("Uploading photo…");
    try {
      const { imageKey, url } = await api<{
        imageKey: string;
        url: string | null;
      }>("/scans/upload-url", "POST", { size: blob.size });
      if (url) {
        const r = await fetch(url, {
          method: "PUT",
          headers: { "Content-Type": "image/jpeg" },
          body: blob,
        });
        if (!r.ok) throw Error("Upload failed. Try again.");
      } else await api("/scans/image/" + imageKey, "PUT", blob);
      setMessage(
        receipt
          ? "Reading grocery lines…"
          : closeUp
            ? "Reading the package…"
            : "Looking at your shelves…",
      );
      const { scanId } = await api<{ scanId: string }>("/scans", "POST", {
        imageKey,
        dateOnly: !!useDate,
        closeUp,
        receipt,
      });
      const socket = io(base.replace(/\/v1$/, "") + "/scans", {
        auth: { token: token() },
        transports: ["websocket"],
      });
      let pushed: Status | undefined,
        count = 0;
      socket.on("connect", () => socket.emit("scan.join", { scanId }));
      socket.on("scan.progress", ({ stage }) => setMessage(stage));
      socket.on("scan.item", ({ item }: { item: Candidate }) => {
        if (!alive.current) return;
        setMessage("Found " + ++count + (count === 1 ? " item" : " items"));
        setFound((names) => [...names, item.name]);
      });
      socket.on(
        "scan.done",
        ({ items }) => (pushed = { status: "DONE", result: items }),
      );
      socket.on(
        "scan.failed",
        ({ reason }) =>
          (pushed = { status: "FAILED", error: reason, result: [] }),
      );
      try {
        for (let attempt = 0; attempt < 50 && alive.current; attempt++) {
          const status: Status =
            pushed || (await api<Status>("/scans/" + scanId));
          if (status.status === "FAILED") throw Error(status.error);
          if (status.status === "DONE") {
            const added: Found[] = [];
            for (const { confidence, ...i } of status.result) {
              const needsReview =
                receipt ||
                closeUp ||
                !!i.needsReview ||
                confidence < 0.8 ||
                !!i.alternatives?.length;
              const prior = choices(i.name, history).prior;
              const duplicate = alreadySeen(i.name, pantry.getState().items, [
                ...items,
                ...added,
              ]);
              added.push({
                ...i,
                shelf: shelves.length,
                original: i.name,
                id: randomUUID(),
                needsReview,
                selected: !needsReview && !duplicate && !prior,
                expiresAt: null,
                shelfLifeDays: null,
                category: i.category || "Other",
              });
            }
            update([...items, ...added]);
            setActive(shelves.length);
            setShelves([...shelves, { id: scanId, uri, aspect }]);
            set("review");
            return;
          }
          for (let tick = 0; tick < 20 && !pushed && alive.current; tick++)
            await sleep(100);
        }
        throw Error("Scan timed out. Try again.");
      } finally {
        socket.disconnect();
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Try another photo.");
      set("error");
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (useDate || !selected.length || busy) return;
    setBusy(true);
    try {
      const saved = await api<Item[]>(
        "/scans/" + shelves[0].id + "/confirm",
        "POST",
        {
          additionalScans: shelves.slice(1).map((s) => s.id),
          items: selected.map(
            ({ name, category, quantity, unit, expiresAt }) => ({
              name,
              category,
              quantity,
              unit,
              expiresAt,
            }),
          ),
        },
      );
      confirmed.current = saved;
      const learned = learn(history, selected);
      if (owner && owner === pantry.getState().owner && learned !== history)
        void Storage.setItem(historyKey, JSON.stringify(learned)).catch(report);
      if (!alive.current) {
        void syncAfterMutation();
        return;
      }
      set("done");
      void syncAfterMutation();
      await sleep(
        reduce ? duration.base : flightTime(saved.length) + duration.base,
      );
      finish();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const adding = shelves.length > 0 && stage !== "review" && stage !== "done";
  const reading = items.length === 1 ? items[0] : undefined;
  function leave() {
    if (busy && stage !== "upload") return;
    if (adding && !busy) {
      setPending(undefined);
      showShelf(active);
    } else close();
  }
  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={stage === "done" ? () => finish() : leave}
    >
      <Animated.View
        style={{ flex: 1, backgroundColor: c.bg }}
        entering={
          reduce
            ? FadeIn.duration(duration.fast)
            : FadeInDown.duration(duration.slow)
        }
      >
        {stage === "done" ? (
          <Arrival
            names={confirmed.current.map((i) => i.name)}
            finish={finish}
          />
        ) : (
          <SafeAreaView
            style={{ flex: 1, padding: 16, gap: 12, backgroundColor: c.bg }}
          >
            <Row style={{ justifyContent: "space-between" }}>
              <T kind="title" style={{ flexShrink: 1 }}>
                {useDate
                  ? "Scan expiry date"
                  : stage === "review"
                    ? "Review items"
                    : stage === "quality"
                      ? "Check photo"
                      : adding
                        ? "Shelf " + (shelves.length + 1)
                        : barcode
                          ? "Scan a product"
                          : receipt
                            ? "Scan a receipt"
                            : closeUp
                              ? "Read a label"
                              : "Scan my fridge"}
              </T>
              <Tap
                label={adding && !busy ? "Back to review" : "Close scanner"}
                onPress={leave}
                style={{ alignItems: "center" }}
              >
                <X color={c.text} />
              </Tap>
            </Row>
            {stage === "camera" && !adding && !useDate && (
              <Row style={{ gap: 8 }}>
                {["Photo", "Label", "Barcode", "Receipt"].map((name) => {
                  const active = mode === name;
                  return (
                    <View key={name} style={{ flex: 1 }}>
                      <Tap
                        label={name}
                        selected={active}
                        disabled={busy}
                        onPress={() => setMode(name)}
                        style={{
                          alignItems: "center",
                          borderRadius: 24,
                          backgroundColor: active ? c.primary : c.surface,
                        }}
                      >
                        <T
                          kind="label"
                          style={{ color: active ? c.onPrimary : c.text }}
                        >
                          {name}
                        </T>
                      </Tap>
                    </View>
                  );
                })}
              </Row>
            )}
            {demo && !barcode && (
              <T kind="label" muted>
                {useDate
                  ? "Demo scan · Uses a sample date"
                  : "Demo scan · Uses sample ingredients"}
              </T>
            )}
            {stage === "quality" && pending ? (
              <ScrollView contentContainerStyle={{ gap: 12 }}>
                <Image
                  source={{ uri: pending.uri }}
                  style={{
                    height: 245,
                    borderRadius: 20,
                    backgroundColor: c.surface,
                  }}
                  resizeMode="contain"
                />
                <T>{pending.warning}</T>
                <T muted kind="caption">
                  No upload yet. Retaking won’t use a scan.
                </T>
                <Button
                  onPress={() => {
                    setPending(undefined);
                    set("camera");
                  }}
                >
                  Retake photo
                </Button>
                <Button
                  variant="secondary"
                  onPress={() => void upload(pending)}
                >
                  Use this photo
                </Button>
              </ScrollView>
            ) : barcode ? (
              <Barcode
                manual={manual ?? close}
                added={() => done?.([], "Pantry")}
              />
            ) : stage === "camera" ? (
              <ScrollView contentContainerStyle={{ flexGrow: 1, gap: 12 }}>
                {perm?.granted ? (
                  <View
                    style={{
                      flexGrow: 1,
                      minHeight: 208,
                      overflow: "hidden",
                      borderRadius: 28,
                    }}
                  >
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      ref={camera}
                      facing="back"
                    />
                    <Viewfinder />
                  </View>
                ) : (
                  <Card>
                    <Mascot mood="thinking" size={108} />
                    <T>
                      {useDate
                        ? "Use your camera to check the expiry line on " +
                          dateTarget +
                          "."
                        : "Use your camera to identify groceries. You’ll review them before saving."}
                    </T>
                    {perm?.canAskAgain === false && Platform.OS !== "web" ? (
                      <Button
                        onPress={() => Linking.openSettings().catch(report)}
                      >
                        Open settings
                      </Button>
                    ) : (
                      <Button onPress={() => request().catch(report)}>
                        Allow camera
                      </Button>
                    )}
                  </Card>
                )}
                <T muted kind="caption">
                  {useDate
                    ? "Frame the complete EXP or Use By line for " +
                      dateTarget +
                      ", including the four-digit year. One photo uses one scan."
                    : receipt
                      ? "Photograph up to 40 grocery lines at a time. Cover names, addresses, payment and loyalty details before uploading."
                      : closeUp
                        ? "Fill the frame with one package. Keep the product name, net weight and expiry in focus and avoid glare."
                        : "Scan up to 3 shelves together. Each photo uses one scan. Try Label for a single package."}
                </T>
                <T muted kind="caption">
                  {demo
                    ? "This test uploads a photo to your configured API."
                    : "Your photo goes to Crisper and Groq for identification. Crisper removes its copy within 24 hours."}
                </T>
                {perm?.granted && (
                  <Button
                    icon={<Camera color={c.onPrimary} />}
                    busy={busy}
                    onPress={() => void start(false)}
                  >
                    Take photo
                  </Button>
                )}
                <Button
                  variant="secondary"
                  busy={busy}
                  onPress={() => void start(true)}
                >
                  Choose from gallery
                </Button>
                <Button
                  variant="ghost"
                  onPress={adding ? leave : (manual ?? close)}
                >
                  {useDate
                    ? "Enter date manually"
                    : adding
                      ? "Back to review"
                      : "Add manually"}
                </Button>
              </ScrollView>
            ) : stage === "error" ? (
              <ScrollView>
                <ScanFailure>
                  <Card>
                    <Mascot mood="thinking" />
                    <T>{message}</T>
                    <Button onPress={() => set("camera")}>Try again</Button>
                    <Button
                      variant="ghost"
                      onPress={adding ? leave : (manual ?? close)}
                    >
                      {useDate
                        ? "Enter date manually"
                        : adding
                          ? "Back to review"
                          : "Add manually"}
                    </Button>
                  </Card>
                </ScanFailure>
              </ScrollView>
            ) : (
              <>
                <View
                  onLayout={(e) => setFrame(e.nativeEvent.layout)}
                  style={{
                    flex: stage === "upload" ? 1 : undefined,
                    height:
                      stage === "review" ? (useDate ? 196 : 140) : undefined,
                    overflow: "hidden",
                    borderRadius: 20,
                    backgroundColor: c.surface,
                  }}
                >
                  <Image
                    source={{ uri: photo }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="contain"
                  />
                  {stage === "upload" && <Viewfinder scanning />}
                  {stage === "review" &&
                    items.map(({ id, box, selected, shelf }, index) => {
                      if (
                        shelf !== active ||
                        !box ||
                        (!selected && !checks[index]?.pending) ||
                        (reviewOnly && !checks[index]?.pending) ||
                        box.length !== 4 ||
                        box.some((n) => n < 0 || n > 1)
                      )
                        return null;
                      const [x, y, right, bottom] = box;
                      if (x >= right || y >= bottom) return null;
                      return (
                        <Animated.View
                          key={id}
                          entering={
                            reduce
                              ? FadeIn.duration(duration.fast)
                              : ZoomIn.delay(
                                  Math.min(10, index) * duration.detection,
                                )
                                  .springify()
                                  .damping(springs.bouncy.damping)
                                  .stiffness(springs.bouncy.stiffness)
                          }
                          style={{
                            position: "absolute",
                            borderRadius: 6,
                            borderWidth: 2,
                            borderColor: selected ? c.primary : c.accent,
                            left: (frame.width - width) / 2 + width * x,
                            top: (frame.height - height) / 2 + height * y,
                            width: width * (right - x),
                            height: height * (bottom - y),
                          }}
                        />
                      );
                    })}
                  {stage === "review" && (
                    <View style={{ position: "absolute", bottom: 6, right: 6 }}>
                      <Tap
                        label="Inspect photo"
                        onPress={() => setInspect(true)}
                        style={{
                          backgroundColor: c.surfaceRaised,
                          borderRadius: 24,
                          paddingHorizontal: 14,
                        }}
                      >
                        <Row style={{ gap: 6 }}>
                          <Magnify size={18} color={c.text} />
                          <T kind="label">Inspect</T>
                        </Row>
                      </Tap>
                    </View>
                  )}
                </View>
                {inspect && (
                  <InspectPhoto
                    photo={photo}
                    aspect={aspect}
                    close={() => setInspect(false)}
                  />
                )}

                {stage === "upload" ? (
                  <View style={{ gap: 8 }}>
                    <T>{message}</T>
                    {long && (
                      <T muted>
                        {receipt
                          ? "Still reading purchases…"
                          : "Still checking your photo…"}
                      </T>
                    )}
                    {!!found.length && (
                      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                        {found.map((name, index) => (
                          <Detection key={index} index={index}>
                            <Card>
                              <T kind="label">{name}</T>
                            </Card>
                          </Detection>
                        ))}
                      </ScrollView>
                    )}
                  </View>
                ) : useDate ? (
                  <ScrollView contentContainerStyle={{ gap: 12 }}>
                    <T kind="heading">{dateTarget}</T>
                    {reading?.suggestedExpiry && reading.expiryText ? (
                      <>
                        <Card>
                          <T muted>Read from label</T>
                          <T>{reading.expiryText}</T>
                          <T kind="title">{reading.suggestedExpiry}</T>
                          <T muted kind="caption">
                            Check the printed date and package. You’ll still
                            need to save your change.
                          </T>
                        </Card>
                        <Button
                          onPress={() => useDate(reading.suggestedExpiry!)}
                        >
                          Use this date
                        </Button>
                      </>
                    ) : (
                      <T>
                        No clear expiry line found. Try a closer photo or leave
                        the date unknown.
                      </T>
                    )}
                    <Button
                      variant="secondary"
                      onPress={() => {
                        setShelves([]);
                        update([]);
                        set("camera");
                      }}
                    >
                      Try another photo
                    </Button>
                    <Button variant="ghost" onPress={close}>
                      Enter date manually
                    </Button>
                  </ScrollView>
                ) : (
                  <>
                    {receipt && (
                      <T muted kind="caption">
                        Select purchases to keep. Receipt dates are never used
                        as expiry dates.
                      </T>
                    )}
                    {!receipt && !closeUp && (
                      <Row style={{ gap: 6 }}>
                        {shelves.map((s, n) => (
                          <Chip
                            key={s.id}
                            name={"Shelf " + (n + 1)}
                            active={active === n}
                            onPress={() => !busy && showShelf(n)}
                          />
                        ))}
                        {shelves.length < 3 && (
                          <Chip
                            name="+ Shelf"
                            active={false}
                            onPress={() => !busy && set("camera")}
                          />
                        )}
                      </Row>
                    )}
                    <Row
                      style={{
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 4,
                      }}
                    >
                      <T kind="label">{selected.length} selected in total</T>
                      {!!pendingCount && (
                        <Chip
                          active={reviewOnly}
                          name={
                            reviewOnly
                              ? "Show all items"
                              : "Check first · " + pendingCount
                          }
                          onPress={() => {
                            setReviewOnly(!reviewOnly);
                            reviewList.current?.scrollTo({
                              y: 0,
                              animated: false,
                            });
                          }}
                        />
                      )}
                    </Row>
                    <ScrollView
                      ref={reviewList}
                      pointerEvents={busy ? "none" : "auto"}
                      contentContainerStyle={{ gap: 8 }}
                    >
                      {!items.some((i) => i.shelf === active) && (
                        <T muted>No items found. Try a closer photo.</T>
                      )}
                      {items.map((item, index) => {
                        if (item.shelf !== active) return null;
                        const check = checks[index];
                        if (!check || (reviewOnly && !check.pending))
                          return null;
                        const { duplicate } = check;
                        const { prior, suggestions } = choices(
                          item.name,
                          history,
                          item.alternatives,
                          !!item.needsReview && !receipt,
                        );
                        const reason = reviewHint(item);
                        const suggestion = item.suggestedExpiry;
                        return (
                          <Detection index={index} key={item.id}>
                            <Card
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                gap: 4,
                                borderWidth: 1,
                                borderColor: item.selected
                                  ? c.primary
                                  : check.pending
                                    ? c.accent
                                    : c.border,
                              }}
                            >
                              <Row style={{ gap: 0 }}>
                                <View style={{ flex: 1 }}>
                                  <Tap
                                    label={
                                      item.name +
                                      ", " +
                                      reviewDetails(item) +
                                      (reason ? ", " + reason : "")
                                    }
                                    selected={item.selected}
                                    onPress={() =>
                                      patchItem(item, {
                                        selected: !item.selected,
                                      })
                                    }
                                  >
                                    <Row style={{ gap: 10 }}>
                                      <View
                                        style={{
                                          width: 24,
                                          height: 24,
                                          borderRadius: 12,
                                          borderWidth: 1.5,
                                          justifyContent: "center",
                                          alignItems: "center",
                                          borderColor: item.selected
                                            ? c.primary
                                            : c.textSecondary,
                                          backgroundColor: item.selected
                                            ? c.primary
                                            : c.surface,
                                        }}
                                      >
                                        {item.selected && (
                                          <Check
                                            color={c.onPrimary}
                                            size={17}
                                            strokeWidth={3}
                                          />
                                        )}
                                      </View>
                                      <View style={{ flex: 1, gap: 2 }}>
                                        <T kind="label">{item.name}</T>
                                        {!!item.labelText && (
                                          <T muted kind="caption">
                                            Label read as “{item.labelText}”
                                          </T>
                                        )}
                                        <T muted kind="caption">
                                          {reviewDetails(item)}
                                        </T>
                                      </View>
                                    </Row>
                                  </Tap>
                                </View>
                                <Tap
                                  label={"Edit " + item.name}
                                  onPress={() => setEdit(index)}
                                  style={{ alignItems: "center" }}
                                >
                                  <Pencil size={19} color={c.text} />
                                </Tap>
                                <Tap
                                  label={"Remove " + item.name}
                                  onPress={() =>
                                    update(items.filter((i) => i !== item))
                                  }
                                  style={{ alignItems: "center" }}
                                >
                                  <Trash2 size={19} color={c.textSecondary} />
                                </Tap>
                              </Row>
                              {!!duplicate && (
                                <T kind="caption" muted>
                                  {item.selected
                                    ? "Possible duplicate · Saving as a separate batch."
                                    : duplicate}
                                </T>
                              )}
                              {!!suggestions.length && !item.selected && (
                                <View style={{ gap: 4 }}>
                                  <T muted kind="caption">
                                    {prior
                                      ? "Last correction on this device · " +
                                        prior
                                      : "Could it be one of these?"}
                                  </T>
                                  <Row style={{ flexWrap: "wrap", gap: 6 }}>
                                    {suggestions.map((name) => (
                                      <Chip
                                        key={name}
                                        name={name}
                                        active={false}
                                        onPress={() => {
                                          const exists = alreadySeen(
                                            name,
                                            stock,
                                            items.filter((i) => i !== item),
                                          );
                                          patchItem(item, {
                                            name,
                                            category: aisle(name),
                                            needsReview: false,
                                            reviewReason: undefined,
                                            alternatives: [item.name],
                                            quantity: null,
                                            unit: null,
                                            labelText: undefined,
                                            selected: !exists,
                                            expiresAt: null,
                                            suggestedExpiry: undefined,
                                            expiryText: undefined,
                                          });
                                        }}
                                      />
                                    ))}
                                  </Row>
                                </View>
                              )}
                              {!!reason && !item.selected && (
                                <Row style={{ gap: 6, paddingVertical: 4 }}>
                                  <CircleHelp
                                    size={16}
                                    color={c.textSecondary}
                                  />
                                  <T kind="caption" muted style={{ flex: 1 }}>
                                    {reason}
                                  </T>
                                </Row>
                              )}
                              {!!suggestion && (
                                <View
                                  style={{
                                    backgroundColor: c.bg,
                                    borderRadius: 14,
                                    padding: 10,
                                    gap: 4,
                                  }}
                                >
                                  <T kind="caption">
                                    {item.expiresAt
                                      ? "Date confirmed"
                                      : "Check the printed date"}
                                    {item.expiryText
                                      ? " · " + item.expiryText
                                      : ""}
                                  </T>
                                  <Tap
                                    label={
                                      (item.expiresAt
                                        ? "Clear date for "
                                        : "Use " + suggestion + " for ") +
                                      item.name
                                    }
                                    style={{
                                      backgroundColor: c.tab.pillBg,
                                      borderRadius: 24,
                                      alignItems: "center",
                                      paddingHorizontal: 8,
                                    }}
                                    onPress={() =>
                                      patchItem(item, {
                                        expiresAt: item.expiresAt
                                          ? null
                                          : suggestion,
                                      })
                                    }
                                  >
                                    <T
                                      kind="label"
                                      style={{
                                        color: c.tab.pillFg,
                                        textAlign: "center",
                                      }}
                                    >
                                      {item.expiresAt
                                        ? "Clear date"
                                        : "Use " + suggestion}
                                    </T>
                                  </Tap>
                                </View>
                              )}
                            </Card>
                          </Detection>
                        );
                      })}
                      <Button
                        variant="secondary"
                        onPress={() => setEdit(items.length)}
                      >
                        Add missing item
                      </Button>
                      {shelves.length === 1 && (
                        <Button
                          variant="ghost"
                          onPress={() => {
                            setShelves([]);
                            update([]);
                            set("camera");
                          }}
                        >
                          Try another photo
                        </Button>
                      )}
                    </ScrollView>
                    {selected.length > 50 ? (
                      <T>Choose at most 50 items across the shelves.</T>
                    ) : (
                      !!selected.length && (
                        <Button busy={busy} onPress={() => void confirm()}>
                          {"Add " +
                            selected.length +
                            (selected.length === 1 ? " item" : " items") +
                            " to pantry"}
                        </Button>
                      )
                    )}
                    {edit !== null && (
                      <EditItem
                        item={items[edit]}
                        suggestedExpiry={items[edit]?.suggestedExpiry}
                        close={() => setEdit(null)}
                        review={(i) => {
                          const draft = [...items];
                          draft[edit] = {
                            ...i,
                            original: items[edit]?.original,
                            shelf: active,
                            selected: true,
                            box: items[edit]?.box,
                            ...(i.name === items[edit]?.name && !i.expiresAt
                              ? {
                                  suggestedExpiry: items[edit].suggestedExpiry,
                                  expiryText: items[edit].expiryText,
                                }
                              : {}),
                          };
                          update(draft);
                        }}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </SafeAreaView>
        )}
      </Animated.View>
    </Modal>
  );
}
