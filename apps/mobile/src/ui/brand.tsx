import { useState, type ReactNode } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { useLang, useT } from "../lib/i18n";
import { C, faceOf, R } from "./theme";

/**
 * Okten's gauge mark, as in the web app: a teal ring open at the lower left with the needle
 * leaving through the gap. The needle takes the given colour, white on indigo, indigo on white.
 */
export function GaugeMark({ size = 32, needle = "#fff" }: { size?: number; needle?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden>
      <Path
        d="M10.4 38.6A18 18 0 1 1 39 37.4"
        fill="none"
        stroke={C.teal}
        strokeWidth={7}
        strokeLinecap="round"
      />
      <Path d="M8.5 37.5 30.5 18.5" stroke={needle} strokeWidth={7} />
    </Svg>
  );
}

type Part = ["p", string] | ["c", number, number, number] | ["r", number, number, number, number];

/** The web app's stroke icons (apps/web/src/app/brand.tsx), on a 24 grid. */
const ICONS: Record<string, Part[]> = {
  station: [
    ["p", "M4 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14"],
    ["p", "M3 20h12M6 9h6"],
    ["p", "M14 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V8l-3-3"],
  ],
  shift: [
    ["c", 12, 12, 8.5],
    ["p", "M12 7.5V12l3 2"],
  ],
  route: [
    ["c", 6, 18, 2.2],
    ["c", 18, 6, 2.2],
    ["p", "M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8"],
  ],
  truck: [
    ["p", "M3 6.5h11v10H3zM14 10h3.5l3 3v3.5H14"],
    ["c", 7, 17.5, 1.8],
    ["c", 17, 17.5, 1.8],
  ],
  camera: [
    ["p", "M4 8h3l1.5-2.5h7L17 8h3v11H4z"],
    ["c", 12, 13, 3.5],
  ],
  image: [
    ["r", 3.5, 4.5, 17, 15],
    ["p", "m3.5 16 5-5 4 4 3-3 5 5"],
    ["c", 15.5, 9, 1.6],
  ],
  check: [["p", "m5 12.5 4.5 4.5L19 7.5"]],
  user: [
    ["c", 12, 8.5, 3.5],
    ["p", "M5 20a7 7 0 0 1 14 0"],
  ],
  out: [
    ["p", "M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"],
    ["p", "M10 8l-4 4 4 4M6 12h9"],
  ],
  signal: [["p", "M4 18h.01M8 18v-3M12 18v-6M16 18V9M20 18V6"]],
  qr: [
    ["r", 4, 4, 6, 6],
    ["r", 14, 4, 6, 6],
    ["r", 4, 14, 6, 6],
    ["p", "M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"],
  ],
};

export function Icon({
  name,
  size = 22,
  color = C.indigo,
}: {
  name: string;
  size?: number;
  color?: string;
}) {
  const parts = ICONS[name] ?? [];
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
    >
      {parts.map((p, i) =>
        p[0] === "p" ? (
          <Path key={i} d={p[1]} />
        ) : p[0] === "c" ? (
          <Circle key={i} cx={p[1]} cy={p[2]} r={p[3]} />
        ) : (
          <Rect key={i} x={p[1]} y={p[2]} width={p[3]} height={p[4]} rx={1} />
        ),
      )}
    </Svg>
  );
}

/**
 * The sign keyline: a 2px ring, then 1.5px of white, then the plate's own colour. Drawn with
 * borders, not an inset shadow, so it shows on every Android version the app supports.
 */
export function Keyline({
  bg,
  ring = C.indigo,
  radius = R.sign,
  style,
  inner,
  children,
}: {
  bg: string;
  ring?: string;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  inner?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <View
      style={[
        { borderWidth: 2, borderColor: ring, borderRadius: radius, backgroundColor: ring },
        style,
      ]}
    >
      <View
        style={[
          {
            flexGrow: 1,
            borderWidth: 1.5,
            borderColor: "rgba(255,255,255,0.95)",
            borderRadius: Math.max(0, radius - 2),
            backgroundColor: bg,
          },
          inner,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/** The pump-number box from the canopy: teal plate, indigo figure, white keyline. Always LTR. */
export function Plate({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <Keyline
      bg={C.teal}
      radius={R.plate}
      style={{ minWidth: 40, height: 30, alignSelf: "center" }}
      inner={{ alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }}
    >
      <Text
        accessibilityLabel={label}
        style={{
          color: C.indigo,
          fontFamily: faceOf("en", 600, "latin"),
          fontSize: 14,
          letterSpacing: 0.3,
          writingDirection: "ltr",
          fontVariant: ["tabular-nums"],
        }}
      >
        {children}
      </Text>
    </Keyline>
  );
}

/** A section's indigo sign band: the heading of a group of plates. */
export function SignBand({ title, right }: { title: string; right?: ReactNode }) {
  const { lang } = useLang();
  return (
    <Keyline
      bg={C.indigo}
      radius={R.sign}
      style={{ minHeight: 44 }}
      inner={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 6,
        paddingStart: 14,
        paddingEnd: 8,
        gap: 8,
      }}
    >
      <Text
        accessibilityRole="header"
        style={{
          color: "#fff",
          fontSize: 16.5,
          fontFamily: faceOf(lang, 700, "head"),
          textAlign: "left",
          flexShrink: 1,
        }}
      >
        {title}
      </Text>
      {right}
    </Keyline>
  );
}

/**
 * A tank's level as the brand gauge: a 270° ring that fills with stock and a needle at the level.
 * Low stock turns the ring amber, near empty red; the percentage under it says it in words too.
 */
export function TankGauge({ share, size = 112 }: { share: number; size?: number }) {
  const clamped = Math.max(0, Math.min(100, share));
  const r = 40;
  const arc = (2 * Math.PI * r * 270) / 360;
  const fill = clamped < 10 ? C.bad : clamped < 25 ? C.gaugeAmber : C.teal;
  const angle = ((135 + (270 * clamped) / 100) * Math.PI) / 180;
  return (
    <Svg width={size} height={(size * 92) / 100} viewBox="0 0 100 92" accessibilityElementsHidden>
      <Circle
        cx={50}
        cy={50}
        r={r}
        fill="none"
        stroke={C.gaugeTrack}
        strokeWidth={11}
        strokeLinecap="round"
        strokeDasharray={`${arc} 999`}
        transform="rotate(135 50 50)"
      />
      {clamped > 0 && (
        <Circle
          cx={50}
          cy={50}
          r={r}
          fill="none"
          stroke={fill}
          strokeWidth={11}
          strokeLinecap="round"
          strokeDasharray={`${(arc * clamped) / 100} 999`}
          transform="rotate(135 50 50)"
        />
      )}
      <Line
        x1={50}
        y1={50}
        x2={50 + Math.cos(angle) * 27}
        y2={50 + Math.sin(angle) * 27}
        stroke={C.indigo}
        strokeWidth={6}
      />
      <Circle cx={50} cy={50} r={5} fill={C.indigo} />
    </Svg>
  );
}

/** The stops a request passes, in order; taken/accepted sit on the stop before them. */
const ROUTE = ["new", "approved", "assigned", "in_transit", "delivered", "completed"] as const;
const STOP_OF: Record<string, number> = {
  new: 0,
  taken: 0,
  approved: 1,
  assigned: 2,
  accepted: 2,
  in_transit: 3,
  delivered: 4,
  completed: 5,
  variance: 5,
};

/**
 * Where a request is on its way from the station to the receipt, drawn as a road with stops, as
 * in the web app. Only the current stop is named on a phone. Stopped requests have no road.
 */
export function RouteStrip({ status }: { status: string }) {
  const t = useT();
  const { lang } = useLang();
  const [width, setWidth] = useState(0);
  const at = STOP_OF[status];
  if (at === undefined) return null;
  const cell = width / ROUTE.length;
  const centre = (at + 0.5) * cell;
  const half = Math.min(centre, width - centre);
  const label =
    at === 0
      ? { start: 0, width, textAlign: "left" as const }
      : at === ROUTE.length - 1
        ? { start: 0, width, textAlign: "right" as const }
        : { start: centre - half, width: 2 * half, textAlign: "center" as const };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ marginVertical: 6, height: 44 }}
    >
      <View style={{ flexDirection: "row" }}>
        {ROUTE.map((stop, i) => (
          <View
            key={stop}
            style={{ flex: 1, alignItems: "center", height: 22, justifyContent: "center" }}
          >
            {i < ROUTE.length - 1 && (
              <View
                style={{ position: "absolute", top: 8, start: "50%", width: "100%", height: 6 }}
              >
                {i < at ? (
                  <Svg width="100%" height={6}>
                    <Rect x={0} y={0} width="100%" height={6} rx={3} fill={C.indigo} />
                    <Line
                      x1={0}
                      y1={3}
                      x2="100%"
                      y2={3}
                      stroke="rgba(255,255,255,0.85)"
                      strokeWidth={1.5}
                      strokeDasharray="5 5"
                    />
                  </Svg>
                ) : (
                  <View style={{ flex: 1, borderRadius: 3, backgroundColor: C.line }} />
                )}
              </View>
            )}
            {i < at ? (
              <View
                style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.indigo }}
              />
            ) : i === at ? (
              <Keyline
                bg={status === "variance" ? C.bad : C.teal}
                ring={status === "variance" ? C.bad : C.indigo}
                radius={R.plate}
                style={{ width: 30, height: 22 }}
              />
            ) : (
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: C.card,
                  borderWidth: 2.5,
                  borderColor: C.line2,
                }}
              />
            )}
          </View>
        ))}
      </View>
      {width > 0 && (
        <Text
          numberOfLines={1}
          style={{
            position: "absolute",
            top: 26,
            ...label,
            fontSize: 11.5,
            color: C.indigo,
            fontFamily: faceOf(lang, 700),
          }}
        >
          {t(status)}
        </Text>
      )}
    </View>
  );
}
