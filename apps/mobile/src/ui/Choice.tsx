import { Pressable, Text, View } from "react-native";
import { C, s } from "./kit";

/** Pick one of a few options, shown as buttons (a phone has no dropdown worth the name). */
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
      <Text style={s.mut}>{label}</Text>
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.value === value }}
          onPress={() => onChange(o.value)}
          style={[
            s.lang,
            { paddingVertical: 10 },
            o.value === value && { borderColor: C.navy, borderWidth: 2 },
          ]}
        >
          <Text style={s.tx}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
