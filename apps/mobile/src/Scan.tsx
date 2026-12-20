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
import { sync } from "./pantryStore";
const reasons = {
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
  reviewReason?: keyof typeof reasons;
};
type Found = Item &
  Pick<
    Candidate,
    "box" | "suggestedExpiry" | "expiryText" | "reviewReason" | "labelText"
  > & {
    selected: boolean;
    needsReview?: boolean;
  };
type Status = { status: string; result: Candidate[]; error?: string };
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
}: {
  close: () => void;
  done: (ids: string[], destination: Page) => void;
  manual: () => void;
}) {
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
    done(ids, destination);
    notify(
      ids.length === 1
        ? "1 item added to pantry"
        : ids.length + " items added to pantry",
    );
  }

  const [mode, setMode] = useState("Photo");
  const barcode = mode === "Barcode",
    receipt = mode === "Receipt",
    closeUp = mode === "Label";
  const [stage, set] = useState<
    "camera" | "upload" | "review" | "done" | "error"
  >("camera");
  const [photo, setPhoto] = useState(""),
    [scan, setScan] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [demo, setDemo] = useState<boolean>();
  const [items, update] = useState<Found[]>([]),
    [edit, setEdit] = useState<number | null>(null);
  const [inspect, setInspect] = useState(false);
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
      update([]);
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
        closeUp,
        receipt,
      });
      setScan(scanId);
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
            update(
              status.result.map(({ confidence, ...i }) => {
                const needsReview =
                  receipt || closeUp || !!i.needsReview || confidence < 0.8;
                return {
                  ...i,
                  id: randomUUID(),
                  needsReview,
                  selected: !needsReview,
                  expiresAt: null,
                  shelfLifeDays: null,
                  category: i.category || "Other",
                };
              }),
            );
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
    if (!selected.length || busy) return;
    setBusy(true);
    try {
      const saved = await api<Item[]>("/scans/" + scan + "/confirm", "POST", {
        items: selected.map(
          ({ name, category, quantity, unit, expiresAt }) => ({
            name,
            category,
            quantity,
            unit,
            expiresAt,
          }),
        ),
      });
      confirmed.current = saved;
      if (!alive.current) {
        void sync();
        return;
      }
      set("done");
      void sync();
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
  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={stage === "done" ? () => finish() : close}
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
                {stage === "review"
                  ? "Review items"
                  : barcode
                    ? "Scan a product"
                    : receipt
                      ? "Scan a receipt"
                      : closeUp
                        ? "Read a label"
                        : "Scan my fridge"}
              </T>
              <Tap
                label="Close scanner"
                onPress={close}
                style={{ alignItems: "center" }}
              >
                <X color={c.text} />
              </Tap>
            </Row>
            {stage === "camera" && (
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
                Demo scan · Uses sample ingredients
              </T>
            )}
            {barcode ? (
              <Barcode manual={manual} added={() => done([], "Pantry")} />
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
                      Use your camera to identify groceries. You’ll review them
                      before saving.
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
                  {receipt
                    ? "Photograph up to 40 grocery lines at a time. Cover names, addresses, payment and loyalty details before uploading."
                    : closeUp
                      ? "Fill the frame with one package. Keep the product name, net weight and expiry in focus and avoid glare."
                      : "Scan one shelf at a time. Keep items apart. Try Label for a single package."}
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
                <Button variant="secondary" onPress={() => void start(true)}>
                  Choose from gallery
                </Button>
                <Button variant="ghost" onPress={manual}>
                  Add manually
                </Button>
              </ScrollView>
            ) : stage === "error" ? (
              <ScrollView>
                <ScanFailure>
                  <Card>
                    <Mascot mood="thinking" />
                    <T>{message}</T>
                    <Button onPress={() => set("camera")}>Try again</Button>
                    <Button variant="ghost" onPress={manual}>
                      Add manually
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
                    height: stage === "review" ? 140 : undefined,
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
                    items.map(({ id, box, selected }, index) => {
                      if (
                        !box ||
                        !selected ||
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
                            borderColor: c.primary,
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
                ) : (
                  <>
                    {receipt && (
                      <T muted kind="caption">
                        Select purchases to keep. Receipt dates are never used
                        as expiry dates.
                      </T>
                    )}
                    <T kind="label">
                      {items.length
                        ? items.length +
                          " found · " +
                          selected.length +
                          " selected"
                        : "No items found. Try a closer photo."}
                    </T>
                    <ScrollView
                      pointerEvents={busy ? "none" : "auto"}
                      contentContainerStyle={{ gap: 8 }}
                    >
                      {items.map((item, index) => {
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
                      <Button variant="ghost" onPress={() => set("camera")}>
                        Try another photo
                      </Button>
                    </ScrollView>
                    {!!selected.length && (
                      <Button busy={busy} onPress={() => void confirm()}>
                        {"Add " +
                          selected.length +
                          (selected.length === 1 ? " item" : " items") +
                          " to pantry"}
                      </Button>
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
