import React, { useState } from "react";
import { Image, Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ZoomIn, ZoomOut, X } from "lucide-react-native";
import { Row, T, Tap, useColors } from "@crisper/ui";

// Keep zoom local. A closer look should never cost another scan.
export function InspectPhoto({
  photo,
  aspect,
  close,
}: {
  photo: string;
  aspect: number;
  close: () => void;
}) {
  const c = useColors();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const width = Math.min(frame.width, frame.height * aspect);
  const height = width / aspect;
  const scale = focus ? 3.5 : 1;
  function offset(frameSize: number, dimension: number, center: number) {
    const size = dimension * scale;
    if (size <= frameSize) return (frameSize - size) / 2;
    return Math.min(
      0,
      Math.max(frameSize - size, frameSize / 2 - center * size),
    );
  }
  return (
    <Modal visible onRequestClose={close} animationType="none">
      <SafeAreaView
        style={{ flex: 1, backgroundColor: c.bg, padding: 16, gap: 12 }}
      >
        <Row style={{ justifyContent: "space-between" }}>
          <T kind="heading" style={{ flexShrink: 1 }}>
            Inspect photo
          </T>
          <Tap
            label="Close photo"
            onPress={close}
            style={{ alignItems: "center" }}
          >
            <X color={c.text} />
          </Tap>
        </Row>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={focus ? "Zoom out" : "Zoom in on photo"}
          style={{
            flex: 1,
            overflow: "hidden",
            borderRadius: 20,
            backgroundColor: c.surface,
          }}
          onLayout={(e) => setFrame(e.nativeEvent.layout)}
          onPress={({ nativeEvent: e }) => {
            if (focus) return setFocus(null);
            if (!width || !height) return;
            const fraction = (p: number, frameSize: number, size: number) =>
              Math.max(0, Math.min(1, (p - (frameSize - size) / 2) / size));
            setFocus({
              x: fraction(e.locationX, frame.width, width),
              y: fraction(e.locationY, frame.height, height),
            });
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              width: width * scale,
              height: height * scale,
              left: offset(frame.width, width, focus?.x ?? 0.5),
              top: offset(frame.height, height, focus?.y ?? 0.5),
            }}
          >
            <Image
              source={{ uri: photo }}
              resizeMode="contain"
              style={{ width: "100%", height: "100%" }}
            />
          </View>
        </Pressable>
        <Row style={{ justifyContent: "center", minHeight: 48 }}>
          {focus ? <ZoomOut color={c.text} /> : <ZoomIn color={c.text} />}
          <T style={{ flexShrink: 1 }}>
            {focus ? "Tap to zoom out" : "Tap a label to zoom in"}
          </T>
        </Row>
      </SafeAreaView>
    </Modal>
  );
}
