import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Directory, File, Paths } from "expo-file-system";
import { shelvePhoto, type PhotoData } from "@okten/client";

const LONGEST_SIDE = 1600;

function photoFolder(): Directory {
  const dir = new Directory(Paths.document, "photos");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/**
 * Take a photo (meter reading, delivery note) or pick one, make it smaller, keep a copy in the
 * app's own folder, and give it its storage path at once, with or without a signal (default 70).
 * Gives the path and the kept copy's address (for a preview); null when the person cancels or
 * refuses the camera.
 */
export async function pickPhoto(
  folder: string,
  source: "camera" | "library",
): Promise<{ path: string; uri: string } | null> {
  const allowed =
    source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!allowed.granted) return null;
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;

  const wide = asset.width >= asset.height;
  const tooBig = Math.max(asset.width, asset.height) > LONGEST_SIDE;
  const context = ImageManipulator.manipulate(asset.uri);
  if (tooBig) context.resize(wide ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });

  const name = `${globalThis.crypto.randomUUID()}.jpg`;
  const kept = new File(photoFolder(), name);
  await new File(saved.uri).move(kept);
  return { path: shelvePhoto(folder, { uri: kept.uri, name, type: "image/jpeg" }), uri: kept.uri };
}

/** The bytes of a kept photo, to upload just before the step that names it. */
export async function readPhoto(file: PhotoData): Promise<Blob | ArrayBuffer> {
  if ("uri" in file) return (await new File(file.uri).bytes()).buffer;
  return file;
}

/** The kept copy is no longer needed once it is uploaded. */
export function forgetPhoto(file: PhotoData) {
  if (!("uri" in file)) return;
  const kept = new File(file.uri);
  if (kept.exists) kept.delete();
}
