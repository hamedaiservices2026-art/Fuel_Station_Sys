import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useT } from "../lib/i18n";
import { pickPhoto } from "../lib/photos";
import { Icon } from "./brand";
import { Txt } from "./kit";
import { C, R } from "./theme";

/**
 * Take or pick one photo, as the web's meter-photo chip: dashed until a photo is attached, then
 * solid teal with a tick. The parent gets the storage path chosen on the phone; the photo is
 * uploaded with the step that names it (default 70).
 */
export function PhotoPicker({
  folder,
  label,
  onPath,
}: {
  folder: string;
  label: string;
  onPath: (path: string) => void;
}) {
  const t = useT();
  const [preview, setPreview] = useState<string | null>(null);
  const take = async (source: "camera" | "library") => {
    const picked = await pickPhoto(folder, source);
    if (!picked) return;
    setPreview(picked.uri);
    onPath(picked.path);
  };
  const has = preview !== null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${t("takePhoto")}`}
          onPress={() => void take("camera")}
          style={{
            flex: 1,
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            paddingHorizontal: 12,
            borderRadius: R.sm,
            borderWidth: 1.5,
            borderStyle: has ? "solid" : "dashed",
            borderColor: has ? C.tealInk : C.line2,
            backgroundColor: has ? C.tealSoft : C.card,
          }}
        >
          <Icon name={has ? "check" : "camera"} size={20} color={has ? C.tealInk : C.indigo} />
          <Txt
            weight={600}
            numberOfLines={1}
            style={{ fontSize: 14, color: has ? C.tealInk : C.indigo, flexShrink: 1 }}
          >
            {label}
          </Txt>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("pickPhoto")}
          onPress={() => void take("library")}
          style={{
            width: 48,
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: R.sm,
            borderWidth: 1.5,
            borderColor: C.line2,
            backgroundColor: C.card,
          }}
        >
          <Icon name="image" size={20} />
        </Pressable>
      </View>
      {preview && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Image
            source={{ uri: preview }}
            style={{ width: 56, height: 56, borderRadius: R.sm }}
            resizeMode="cover"
          />
          <Txt style={{ fontSize: 13, color: C.tealInk, flexShrink: 1 }}>{t("photoReady")}</Txt>
        </View>
      )}
    </View>
  );
}
