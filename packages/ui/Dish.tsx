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
  const photo = recipePhotos[id];
  if (!photo) return null;
  return (
    <Text style={[typography.caption, { color: colors.textSecondary }]}>
      Serving example · Photo credit{" "}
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
      {" · Cropped to fit"}
    </Text>
  );
}
