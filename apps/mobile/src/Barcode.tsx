import React, { useEffect, useRef, useState } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ScanBarcode } from "lucide-react-native";
import {
  Button,
  Card,
  Field,
  Row,
  Sheet,
  T,
  Tap,
  useColors,
  useMotion,
} from "@crisper/ui";
import { report } from "./api";
import { EditItem } from "./Pantry";
import { lookup, Product, retailCode } from "./products";

export function Barcode({
  manual,
  added,
}: {
  manual: () => void;
  added: () => void;
}) {
  const [perm, request] = useCameraPermissions();
  const c = useColors(),
    { pulse } = useMotion();
  const [code, setCode] = useState("");
  const [entry, setEntry] = useState(false);
  const [digits, setDigits] = useState("");
  const [problem, setProblem] = useState("");
  const [match, setMatch] = useState<Product | null>(null);
  const [editing, setEditing] = useState(false);
  const active = useRef<AbortController | null>(null);
  const locked = useRef(false);
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  function reset() {
    active.current?.abort();
    active.current = null;
    locked.current = false;
    setMatch(null);
    setCode("");
    setProblem("");
    setDigits("");
  }
  async function read(raw: string) {
    const next = retailCode(raw);
    if (!next || locked.current) return;
    locked.current = true;
    setCode(next);
    setEntry(false);
    pulse("medium");
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const product = await lookup(next, controller.signal);
      if (controller.signal.aborted) return;
      if (product) setMatch(product);
      else
        setProblem(
          "No product found for this code. You can still add it by hand.",
        );
    } catch {
      if (controller === active.current)
        setProblem(
          "Couldn’t reach Open Food Facts. Check your connection or add the item manually.",
        );
    } finally {
      clearTimeout(timer);
    }
  }
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, gap: 12 }}>
      {!code ? (
        <>
          {perm?.granted ? (
            <View
              style={{
                flexGrow: 1,
                minHeight: 220,
                borderRadius: 24,
                overflow: "hidden",
                backgroundColor: c.surface,
              }}
            >
              {!entry && (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  barcodeScannerSettings={{
                    barcodeTypes: ["ean13", "ean8", "upc_a"],
                  }}
                  onBarcodeScanned={({ data }) => void read(data)}
                />
              )}
              <View
                pointerEvents="none"
                style={{
                  ...StyleSheet.absoluteFill,
                  justifyContent: "center",
                  padding: 24,
                }}
              >
                <View
                  style={{
                    borderColor: "white",
                    borderRadius: 18,
                    borderWidth: 2,
                    height: 125,
                    justifyContent: "center",
                  }}
                >
                  <View style={{ height: 2, backgroundColor: c.primary }} />
                </View>
              </View>
            </View>
          ) : (
            <Card>
              <ScanBarcode color={c.primary} size={36} />
              <T>Use the camera to read a product barcode.</T>
              <Button
                onPress={() =>
                  perm?.canAskAgain === false
                    ? Linking.openSettings().catch(report)
                    : request().catch(report)
                }
              >
                {perm?.canAskAgain === false ? "Open settings" : "Allow camera"}
              </Button>
            </Card>
          )}
          <T>Center one EAN or UPC-A barcode in the frame.</T>
          <T muted kind="caption">
            Only the number goes to Open Food Facts. Your camera image stays on
            this phone.
          </T>
          <Button variant="secondary" onPress={() => setEntry(true)}>
            Enter barcode number
          </Button>
        </>
      ) : (
        <Card>
          <Row>
            <ScanBarcode size={24} color={c.primary} />
            <T kind="label">{code}</T>
          </Row>
          {match ? (
            <>
              <T kind="title">{match.name}</T>
              {!!(match.brand || match.size) && (
                <T muted>
                  {[match.brand, match.size].filter(Boolean).join(" · ")}
                </T>
              )}
              <T>
                Check the product and pack size. Enter the printed expiry date
                if you can read it.
              </T>
              <Button onPress={() => setEditing(true)}>Review and add</Button>
            </>
          ) : problem ? (
            <>
              <T>{problem}</T>
              <Button onPress={manual}>Add by hand</Button>
            </>
          ) : (
            <T>Looking up product…</T>
          )}
          <Tap
            label="View product on Open Food Facts"
            onPress={() =>
              Linking.openURL(
                "https://world.openfoodfacts.org/product/" + code,
              ).catch(report)
            }
          >
            <T muted kind="caption" style={{ textDecorationLine: "underline" }}>
              Product data © Open Food Facts contributors · ODbL
            </T>
          </Tap>
          <Button variant="secondary" onPress={reset}>
            Scan again
          </Button>
        </Card>
      )}
      {!code && (
        <Button variant="ghost" onPress={manual}>
          Add manually
        </Button>
      )}
      {entry && (
        <Sheet title="Enter barcode" close={() => setEntry(false)}>
          <Field
            label="8, 12 or 13 digits"
            value={digits}
            maxLength={13}
            keyboardType="number-pad"
            onChangeText={(s) => setDigits(s.replace(/\D/g, ""))}
          />
          {digits.length >= 8 && !retailCode(digits) && (
            <T muted>Check the number printed under the bars.</T>
          )}
          {retailCode(digits) && (
            <Button onPress={() => void read(digits)}>Look up product</Button>
          )}
        </Sheet>
      )}
      {editing && match && (
        <EditItem
          initial={match}
          close={() => setEditing(false)}
          added={added}
        />
      )}
    </ScrollView>
  );
}
