import { tr, scriptStyle, useLanguage } from "./language";
import React, { memo } from "react";
import { Alert, Image, Linking, Text, View } from "react-native";
import { Utensils } from "lucide-react-native";
import { useColors } from "./motion";
import { typography } from "./tokens";
import { recipePhotos } from "./recipePhotos";

export const Dish = memo(function Dish({
  id,
  height = 184,
}: {
  id: string;
  height?: number;
}) {
  const colors = useColors();
  const photo = recipePhotos[id];
  if (!photo) {
    return (
      <View
        style={{
          height,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bg,
        }}
      >
        <Utensils color={colors.textSecondary} size={28} />
      </View>
    );
  }
  return (
    <Image
      accessible={false}
      source={photo.source()}
      style={{ width: "100%", height, backgroundColor: colors.bg }}
      resizeMode="cover"
      fadeDuration={0}
    />
  );
});

function openCredit(url: string) {
  void Linking.openURL(url).catch(() => Alert.alert("Couldn’t open link", url));
}

export function DishCredit({ id }: { id: string }) {
  const colors = useColors();
  useLanguage();
  const photo = recipePhotos[id];
  if (!photo) return null;
  const label = tr("Serving example · Photo credit");
  return (
    <Text
      style={[
        typography.caption,
        { color: colors.textSecondary },
        scriptStyle(label, typography.caption.fontSize),
      ]}
    >
      {label}{" "}
      <Text
        accessibilityRole="link"
        style={{ textDecorationLine: "underline" }}
        onPress={() => openCredit(photo.page)}
      >
        {photo.author}
      </Text>
      {" · "}
      <Text
        accessibilityRole="link"
        style={{ textDecorationLine: "underline" }}
        onPress={() => openCredit(photo.licenseUrl)}
      >
        {photo.license}
      </Text>
      {" · " + tr("Cropped to fit")}
    </Text>
  );
}
