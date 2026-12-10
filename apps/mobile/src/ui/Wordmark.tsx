import { Text, View } from "react-native";
import { GaugeMark } from "./brand";
import { C, FONTS } from "./theme";

/** The mark beside the bilingual name, as on the forecourt canopy, for indigo ground. */
export function Wordmark({ sub, size = 52 }: { sub?: string; size?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <GaugeMark size={size} />
      <View style={{ gap: 2 }}>
        <Text
          style={{
            color: "#fff",
            fontFamily: FONTS.latin[600],
            fontSize: size * 0.54,
            letterSpacing: 3.5,
          }}
        >
          OKTEN
        </Text>
        <Text
          style={{
            color: "#fff",
            fontFamily: FONTS.kufi,
            fontSize: size * 0.33,
            textAlign: "left",
          }}
        >
          اوكتين
        </Text>
        {sub ? (
          <Text
            style={{
              color: C.onIndigoMut,
              fontFamily: FONTS.arabic[400],
              fontSize: 14,
              textAlign: "left",
            }}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
