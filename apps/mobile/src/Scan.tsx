import React, { useContext, useEffect, useRef, useState } from "react";
import {
  Image,
  View,
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { launchImageLibraryAsync } from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { randomUUID } from "expo-crypto";
import * as Haptics from "expo-haptics";
import {
  Camera,
  Check,
  Pencil,
  Trash2,
  X,
  Refrigerator,
} from "lucide-react-native";
import { io } from "socket.io-client";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withDelay,
  FadeIn,
  ZoomIn,
  useReducedMotion,
  cancelAnimation,
  Easing,
} from "react-native-reanimated";
import {
  Button,
  Card,
  Chip,
  Row,
  T,
  Tap,
  useColors,
  Theme,
  duration,
  springs,
} from "@crisper/ui";
import { api, base, token, Item, report } from "./api";
import { EditItem } from "./Pantry";
import { sync } from "./pantryStore";
type Found = Item & { confidence: number; selected: boolean; box?: number[] };
type Status = { status: string; result: Found[]; error?: string };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function Laser() {
  const t = useSharedValue(0),
    reduce = useReducedMotion();
  useEffect(() => {
    t.value = reduce
      ? 0.5
      : withRepeat(
          withTiming(1, { duration: 1600, easing: Easing.linear }),
          -1,
          false,
        );
    return () => cancelAnimation(t);
  }, [reduce]);
  const style = useAnimatedStyle(() => ({
    top: (t.value * 100 + "%") as `${number}%`,
    opacity: Math.min(1, t.value * 5, (1 - t.value) * 5),
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          height: 3,
          backgroundColor: "#4CC585",
          left: 0,
          right: 0,
        },
        style,
      ]}
    />
  );
}
function Fly({ name, index }: { name: string; index: number }) {
  const t = useSharedValue(0),
    reduce = useReducedMotion(),
    { width, height } = useWindowDimensions();
  useEffect(() => {
    t.value = withDelay(
      reduce ? 0 : index * 60,
      withTiming(1, { duration: reduce ? duration.fast : 500 }),
    );
  }, []);
  const motion = useAnimatedStyle(() =>
    reduce
      ? { opacity: 1 - t.value }
      : {
          opacity: 1 - t.value ** 4,
          transform: [
            { translateX: (58 - width / 2) * t.value },
            {
              translateY:
                (height * 0.5 - 75) * t.value -
                96 * Math.sin(Math.PI * t.value),
            },
            { scale: 1 - 0.7 * t.value },
          ],
        },
  );
  return (
    <Animated.View
      style={[
        { position: "absolute", alignSelf: "center", top: "50%" },
        motion,
      ]}
    >
      <Card>
        <T>{name}</T>
      </Card>
    </Animated.View>
  );
}
export function Scan({
  close,
  done,
  manual,
}: {
  close: () => void;
  done: () => void;
  manual: () => void;
}) {
  const camera = useRef<CameraView>(null),
    alive = useRef(true);
  const [perm, request] = useCameraPermissions();
  const c = useColors(),
    { haptics } = useContext(Theme),
    reduce = useReducedMotion();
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
      set("upload");
      setPhoto(source.uri);
      setMessage("Preparing your photo…");
      const { width, height } = source;
      const result = await manipulateAsync(
        source.uri,
        Math.max(width, height) > 1280
          ? [{ resize: width > height ? { width: 1280 } : { height: 1280 } }]
          : [],
        { compress: 0.76, format: SaveFormat.JPEG },
      );
      setPhoto(result.uri);
      setAspect(result.width / result.height);
      const blob = await (await fetch(result.uri)).blob();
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
      setMessage("Looking at your shelves…");
      const { scanId } = await api<{ scanId: string }>("/scans", "POST", {
        imageKey,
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
      socket.on("scan.item", () => setMessage("Found " + ++count + " items"));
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
              status.result.map((i) => ({
                ...i,
                id: randomUUID(),
                selected: i.confidence >= 0.5,
                expiresAt: "",
                category: i.category || "Other",
              })),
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
      await api("/scans/" + scan + "/confirm", "POST", {
        items: selected.map(
          ({ name, category, quantity, unit, expiresAt }) => ({
            name,
            category,
            quantity,
            unit,
            expiresAt: expiresAt || undefined,
          }),
        ),
      });
      set("done");
      if (haptics)
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      await Promise.all([
        sync(),
        sleep(
          reduce ? duration.fast : 600 + Math.min(selected.length, 12) * 60,
        ),
      ]);
      if (alive.current) done();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <SafeAreaView
        style={{ flex: 1, padding: 16, gap: 12, backgroundColor: c.bg }}
      >
        <Row style={{ justifyContent: "space-between" }}>
          <T kind="title">
            {stage === "review" ? "Review items" : "Scan my fridge"}
          </T>
          <Tap
            label="Close scanner"
            onPress={close}
            style={{ alignItems: "center" }}
          >
            <X color={c.text} />
          </Tap>
        </Row>
        {demo && (
          <T kind="label" muted>
            Demo scan · Uses sample ingredients
          </T>
        )}
        {stage === "camera" ? (
          <>
            {perm?.granted ? (
              <View style={{ flex: 1, overflow: "hidden", borderRadius: 28 }}>
                <CameraView
                  style={StyleSheet.absoluteFill}
                  ref={camera}
                  facing="back"
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    inset: 28,
                    borderColor: "#FFFFFF",
                    borderWidth: 2,
                    borderRadius: 28,
                  }}
                />
              </View>
            ) : (
              <Card>
                <T>
                  Use your camera to identify groceries. You’ll review them
                  before saving.
                </T>
                <Button onPress={() => void request()}>Allow camera</Button>
              </Card>
            )}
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
          </>
        ) : stage === "error" ? (
          <Card>
            <T>{message}</T>
            <Button onPress={() => set("camera")}>Try again</Button>
            <Button variant="ghost" onPress={manual}>
              Add manually
            </Button>
          </Card>
        ) : stage === "done" ? (
          <>
            {selected.slice(0, 12).map((i, index) => (
              <Fly key={i.id} name={i.name} index={index} />
            ))}
            <View style={{ position: "absolute", bottom: 44, left: 40 }}>
              <Refrigerator color={c.primary} size={28} />
            </View>
          </>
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
              {stage === "upload" && <Laser />}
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
                          : ZoomIn.delay(Math.min(10, index) * 80)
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
            </View>
            {stage === "upload" ? (
              <T>{message}</T>
            ) : (
              <>
                <T>
                  {items.length} found · {selected.length} selected
                </T>
                <ScrollView contentContainerStyle={{ gap: 8 }}>
                  {items.map((item, index) => (
                    <Animated.View
                      key={item.id}
                      entering={
                        reduce
                          ? FadeIn.duration(duration.fast)
                          : ZoomIn.springify()
                              .damping(springs.bouncy.damping)
                              .delay(Math.min(index, 10) * 80)
                      }
                    >
                      <Card style={{ paddingVertical: 4 }}>
                        <Row>
                          <View style={{ flex: 1 }}>
                            <Tap
                              selected={item.selected}
                              onPress={() =>
                                update(
                                  items.map((i) =>
                                    i === item
                                      ? { ...i, selected: !i.selected }
                                      : i,
                                  ),
                                )
                              }
                            >
                              <Row>
                                <View
                                  style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 12,
                                    borderWidth: 1,
                                    borderColor: c.primary,
                                    backgroundColor: item.selected
                                      ? c.primary
                                      : c.surface,
                                  }}
                                >
                                  {item.selected && (
                                    <Check color={c.onPrimary} size={20} />
                                  )}
                                </View>
                                <View style={{ flex: 1 }}>
                                  <T>{item.name}</T>
                                  <T muted kind="caption">
                                    {item.confidence < 0.5 ? "Maybe · " : ""}
                                    {Math.round(item.confidence * 100)}%
                                    {item.quantity ? " · " + item.quantity : ""}
                                  </T>
                                </View>
                              </Row>
                            </Tap>
                          </View>
                          <Tap
                            label={"Edit " + item.name}
                            onPress={() => setEdit(index)}
                          >
                            <Pencil size={20} color={c.text} />
                          </Tap>
                          <Tap
                            label={"Remove " + item.name}
                            onPress={() =>
                              update(items.filter((i) => i !== item))
                            }
                          >
                            <Trash2 size={20} color={c.textSecondary} />
                          </Tap>
                        </Row>
                      </Card>
                    </Animated.View>
                  ))}
                  <Button
                    variant="secondary"
                    onPress={() => setEdit(items.length)}
                  >
                    Add missing item
                  </Button>
                </ScrollView>
                {!!selected.length && (
                  <Button busy={busy} onPress={() => void confirm()}>
                    Confirm and save
                  </Button>
                )}
                {edit !== null && (
                  <EditItem
                    item={items[edit]}
                    close={() => setEdit(null)}
                    review={(i) => {
                      const draft = [...items];
                      draft[edit] = { ...i, selected: true, confidence: 1 };
                      update(draft);
                    }}
                  />
                )}
              </>
            )}
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}
