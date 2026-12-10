import { useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useT } from "../lib/i18n";
import { Icon } from "./brand";
import { Button, Note } from "./kit";
import { C } from "./theme";

/**
 * Read the station's QR code with the camera. Typing the code stays possible for a damaged QR or
 * a refused camera.
 */
export function QrScanner({ onCode }: { onCode: (code: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [permission, ask] = useCameraPermissions();
  const start = async () => {
    const granted = permission?.granted || (await ask()).granted;
    if (granted) setOpen(true);
  };
  return (
    <>
      <Button
        tone="primary"
        icon={<Icon name="qr" color="#fff" />}
        label={t("scanQr")}
        onPress={() => void start()}
      />
      {permission && !permission.granted && !permission.canAskAgain && (
        <Note tone="bad">{t("cameraRefused")}</Note>
      )}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={st.full}>
          <CameraView
            style={st.full}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => {
              setOpen(false);
              onCode(data.trim());
            }}
          />
          <View pointerEvents="none" style={st.frame} />
          <View style={st.close}>
            <Button tone="ghost" label={t("cancel")} onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}

const st = StyleSheet.create({
  full: { flex: 1, backgroundColor: "#000" },
  frame: {
    position: "absolute",
    top: "25%",
    alignSelf: "center",
    width: 240,
    height: 240,
    borderRadius: 14,
    borderWidth: 4,
    borderColor: C.teal,
  },
  close: { position: "absolute", bottom: 40, left: 20, right: 20 },
});
