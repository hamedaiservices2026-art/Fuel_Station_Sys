import { Pressable, View } from "react-native";
import { s, Txt } from "./kit";
import { C, R } from "./theme";

/** Pick one of a few options, shown as big rows with a radio (a phone has no dropdown worth the name). */
export function Choice<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  label: string;
}) {
  return (
    <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Txt weight={600} style={s.label}>
        {label}
      </Txt>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              minHeight: 48,
              paddingHorizontal: 12,
              borderRadius: R.sm,
              borderWidth: on ? 2 : 1.5,
              borderColor: on ? C.tealInk : C.line2,
              backgroundColor: on ? C.tealSoft : C.card,
            }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: on ? C.tealInk : C.line2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {on && (
                <View
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.tealInk }}
                />
              )}
            </View>
            <Txt weight={on ? 600 : 400} style={{ flexShrink: 1 }}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
