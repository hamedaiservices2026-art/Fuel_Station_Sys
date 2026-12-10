import { useState } from "react";
import { Image, View } from "react-native";
import { useT } from "../lib/i18n";
import { pickPhoto } from "../lib/photos";
import { Button, Note, s } from "./kit";

/**
 * Take or pick one photo. The parent gets the storage path chosen on the phone; the photo is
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
  return (
    <View style={{ gap: 6 }}>
      <View style={s.row}>
        <Button
          tone="ghost"
          label={`${label}: ${t("takePhoto")}`}
          onPress={() => void take("camera")}
        />
        <Button tone="ghost" label={t("pickPhoto")} onPress={() => void take("library")} />
      </View>
      {preview && (
        <>
          <Image
            source={{ uri: preview }}
            style={{ height: 120, borderRadius: 8 }}
            resizeMode="cover"
          />
          <Note tone="ok">{t("photoReady")}</Note>
        </>
      )}
    </View>
  );
}
