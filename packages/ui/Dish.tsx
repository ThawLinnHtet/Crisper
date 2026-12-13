import React, { memo } from "react";
import { View } from "react-native";
import Svg, { G, Path, Circle, Ellipse, Rect } from "react-native-svg";

// A single overhead place setting with a different dish and garnish for each recipe.
const cream = "#FFF6DF",
  leaf = "#29734D",
  lightLeaf = "#79A53A",
  ink = "#29483D",
  yolk = "#FFCA46";
const vegetable: Record<string, string> = {
  spinach: leaf,
  kale: "#376645",
  mushroom: "#B27447",
  tomato: "#E94931",
  potato: "#FBC46C",
  capsicum: "#E35434",
  carrot: "#F18429",
  cabbage: "#9280AC",
  corn: "#FFBE31",
  broccoli: "#348758",
  avocado: "#91BA4A",
  cucumber: "#7BA766",
  apple: "#CC4841",
  radish: "#EC6370",
  pear: "#C2C551",
  leek: "#789E48",
  cauliflower: "#F8DBA0",
  pumpkin: "#F28B36",
  mango: "#FFAC20",
  zucchini: "#538458",
  peas: "#75B03F",
  blueberry: "#735C9D",
  strawberry: "#EA526A",
  peach: "#FC935C",
  pineapple: "#F7B431",
  eggplant: "#765578",
  lettuce: "#6CA653",
};
function Sprig({
  x,
  y,
  angle = 0,
  scale = 1,
}: {
  x: number;
  y: number;
  angle?: number;
  scale?: number;
}) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
      <Path d="M0 11Q-23 -7 -6 -18Q10 -9 0 11" fill={leaf} />
      <Path d="M0 10Q-1 -9 18 -8Q18 6 0 10" fill={lightLeaf} />
      <Path
        d="M1 14L-5 -9M0 10L11 -2"
        stroke="#C5D785"
        strokeWidth="1.2"
        fill="none"
        strokeLinecap="round"
      />
    </G>
  );
}
function Slice({
  name,
  x,
  y,
  angle = 0,
  scale = 1,
}: {
  name: string;
  x: number;
  y: number;
  angle?: number;
  scale?: number;
}) {
  const color = vegetable[name] || leaf;
  return (
    <G transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
      {name === "mushroom" ? (
        <>
          <Path d="M-13 1A13 11 0 1 1 13 1H5L6 10H-6L-4 1Z" fill="#98523D" />
          <Path d="M-10 -2Q0 -15 10 -2L3 -3L3 8H-3L-3 -3Z" fill="#FAE2BF" />
        </>
      ) : name === "avocado" || name === "pear" ? (
        <>
          <Path d="M-16 4Q-10 -13 13 -9Q2 17 -16 4" fill={leaf} />
          <Path d="M-14 3Q-4 -9 12 -8Q-1 13 -14 3" fill="#C9D965" />
        </>
      ) : name === "broccoli" ? (
        <>
          <Path d="M-3 12L-4 -5L3 -5L4 12" fill="#77AC4C" />
          <Path
            d="M-12 0Q-16 -8 -8 -8Q0 -19 6 -9Q17 -9 12 0Q0 6 -12 0"
            fill={color}
          />
        </>
      ) : ["spinach", "kale", "lettuce", "leek"].includes(name) ? (
        <Sprig x={0} y={0} scale={0.84} />
      ) : ["capsicum", "cabbage", "eggplant"].includes(name) ? (
        <Path d="M-12 -7Q0 10 14 -2L13 5Q-3 18 -14 -1Z" fill={color} />
      ) : name === "peas" || name === "blueberry" ? (
        <>
          {[
            [-5, 3],
            [5, 1],
            [0, -6],
          ].map(([cx, cy], i) => (
            <Circle key={i} cx={cx} cy={cy} r={4} fill={color} />
          ))}
        </>
      ) : (
        <>
          <Circle r={11} fill={color} />
          <Circle
            r={8}
            fill={
              ["radish", "cucumber", "zucchini", "apple"].includes(name)
                ? cream
                : "#FFFFFF"
            }
            opacity={
              ["radish", "cucumber", "zucchini", "apple"].includes(name)
                ? 0.88
                : 0.22
            }
          />
          {[0, 120, 240].map((a) => (
            <Ellipse
              key={a}
              cy={4.8}
              rx={1.2}
              ry={2}
              fill={name === "tomato" ? "#FFE592" : color}
              transform={"rotate(" + a + ")"}
            />
          ))}
        </>
      )}
    </G>
  );
}
function Food({ main, kind }: { main: string; kind: string }) {
  const color = vegetable[main] || leaf;
  const scatter = [
    [132, 86, -20],
    [151, 64, 10],
    [178, 55, -40],
    [204, 70, 30],
    [225, 92, 50],
    [199, 112, -70],
    [165, 119, 0],
    [141, 107, 55],
    [185, 87, -45],
    [163, 91, 30],
  ];
  if (kind === "smoothie")
    return (
      <>
        <Ellipse cx={186} cy={151} rx={52} ry={9} fill={ink} opacity={0.13} />
        <Path d="M135 51L149 145Q181 157 211 145L225 51Z" fill="#FFF9F0" />
        <Path d="M141 57L153 141Q182 149 207 141L219 57Z" fill={color} />
        <Ellipse cx={180} cy={54} rx={45} ry={12} fill={color} />
        <Ellipse
          cx={180}
          cy={52}
          rx={42}
          ry={9}
          fill="#FFFFFF"
          opacity={0.36}
        />
        <Path
          d="M193 52L205 17H229"
          fill="none"
          stroke={ink}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M150 70L157 124"
          stroke="#fff"
          strokeWidth={6}
          strokeLinecap="round"
          opacity={0.52}
        />
        <Slice name={main} x={150} y={47} scale={1.35} />
        <Sprig x={171} y={40} angle={13} />
        <Slice name={main} x={228} y={141} />
      </>
    );
  const skillet = kind.includes("skillet"),
    toast = kind === "toast",
    soup = kind === "soup",
    pasta = kind === "pasta",
    wrap = kind === "wraps",
    egg = kind === "omelette";
  return (
    <>
      <Circle cx={185} cy={98} r={77} fill="#6F3F27" opacity={0.18} />
      {skillet && (
        <Rect
          x={235}
          y={81}
          width={80}
          height={18}
          rx={9}
          fill={ink}
          transform="rotate(-18 235 90)"
        />
      )}
      <Circle cx={180} cy={90} r={77} fill={skillet ? ink : "#FFFCF1"} />
      <Circle
        cx={180}
        cy={90}
        r={68}
        fill={skillet ? "#172F29" : "#F4ECD9"}
        stroke={skillet ? "#507568" : "#DDCAB0"}
        strokeWidth={1.6}
      />
      {!skillet && (
        <Circle
          cx={180}
          cy={90}
          r={72}
          fill="none"
          stroke="#3B8077"
          strokeDasharray="3 5"
          strokeWidth={2}
        />
      )}
      {soup ? (
        <>
          <Circle cx={180} cy={90} r={62} fill={color} />
          <Path
            d="M145 122C104 66 200 9 228 85C248 149 135 144 155 83C164 57 203 66 196 95Q189 110 172 97"
            stroke={cream}
            strokeWidth={5}
            opacity={0.83}
            fill="none"
            strokeLinecap="round"
          />
          <Sprig x={186} y={88} angle={48} />
          <Slice name={main} x={154} y={66} scale={0.68} />
        </>
      ) : egg ? (
        <G transform="rotate(-16 180 90)">
          <Path
            d="M119 89Q128 40 175 37Q221 31 242 90L234 110L134 110Z"
            fill="#D58323"
          />
          {[133, 161, 192, 223].map((x, i) => (
            <Slice
              key={x}
              name={i % 2 ? main : "tomato"}
              x={x}
              y={100}
              angle={x}
              scale={1.24}
            />
          ))}
          <Path
            d="M119 88Q120 66 142 51Q164 33 189 39Q225 39 242 89Q236 100 220 96T190 99Q162 105 151 98T119 88"
            fill={yolk}
          />
          <Path d="M128 78Q143 45 181 45Q151 48 140 75Z" fill="#FFE38B" />
          <Path
            d="M130 115Q184 130 235 110Q217 146 174 146Q141 142 130 115"
            fill="#EEA32B"
          />
          <Path
            d="M131 113Q182 123 234 110Q213 135 177 138Q154 140 131 113"
            fill="#FFCD50"
          />
          <Slice name={main} x={184} y={65} scale={1.1} angle={24} />
          <Sprig x={163} y={66} angle={-50} scale={0.62} />
        </G>
      ) : toast || wrap ? (
        <G transform="rotate(-25 180 90)">
          {[0, 1].map((i) => (
            <G key={i} transform={"translate(" + (i ? 207 : 153) + " 89)"}>
              <Rect
                x={-25}
                y={-46}
                width={50}
                height={92}
                rx={wrap ? 19 : 10}
                fill={wrap ? "#D39956" : "#AF562A"}
              />
              <Rect
                x={-21}
                y={-42}
                width={42}
                height={83}
                rx={12}
                fill={wrap ? "#FADEA6" : "#FFD990"}
              />
              {[-32, -12, 8, 25].map((y, j) => (
                <Slice
                  key={y}
                  name={j === 1 ? "tomato" : main}
                  x={j % 2 ? -5 : 5}
                  y={y}
                  scale={1.1}
                  angle={j * 40}
                />
              ))}
              {wrap && (
                <Path d="M-23 -16L24 2L19 40Q0 49 -17 40Z" fill={cream} />
              )}
            </G>
          ))}
        </G>
      ) : (
        <>
          <Circle
            cx={180}
            cy={90}
            r={60}
            fill={
              skillet
                ? "#CD6036"
                : pasta
                  ? "#E89133"
                  : kind.includes("salad")
                    ? "#9FBD5F"
                    : kind.includes("tofu")
                      ? "#B96930"
                      : "#EEC995"
            }
          />
          {pasta
            ? Array.from({ length: 11 }, (_, i) => (
                <Path
                  key={i}
                  transform={"rotate(" + i * 33 + " 180 90)"}
                  d="M128 98C117 54 204 19 181 83S235 143 225 75"
                  fill="none"
                  stroke={i % 3 ? "#FFDB77" : "#F5AB45"}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              ))
            : Array.from({ length: 34 }, (_, i) => {
                const a = i * 2.4,
                  d = Math.sqrt(i) * 9.3,
                  x = 180 + Math.cos(a) * d,
                  y = 90 + Math.sin(a) * d;
                return skillet ? (
                  <Circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={7}
                    fill="#FFCA79"
                    stroke="#CE823A"
                    strokeWidth={2}
                  />
                ) : kind.includes("rice") ? (
                  <Ellipse
                    key={i}
                    cx={x}
                    cy={y}
                    rx={6}
                    ry={2.7}
                    fill="#FFF3C9"
                    transform={`rotate(${i * 43} ${x} ${y})`}
                  />
                ) : (
                  <Rect
                    key={i}
                    x={x - 8}
                    y={y - 8}
                    width={16}
                    height={16}
                    rx={2}
                    fill={i % 3 === 1 ? "#80AB4E" : cream}
                    transform={`rotate(${i * 27} ${x} ${y})`}
                  />
                );
              })}
          {scatter.map(([x, y, a], i) => (
            <Slice
              key={i}
              name={i % 3 === 0 ? "spinach" : i % 3 === 2 ? "tomato" : main}
              x={x}
              y={y}
              angle={a}
              scale={i % 3 === 1 ? 1.1 : 0.68}
            />
          ))}
        </>
      )}
      {scatter.map(([x, y], i) => (
        <G key={i}>
          <Circle cx={x + 4} cy={y + 8} r={1.5} fill="#63331F" />
          <Path
            d={`M${x - 5} ${y + 1}l5 -3`}
            stroke={leaf}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        </G>
      ))}
    </>
  );
}
export const Dish = memo(function Dish({
  title,
  height = 184,
  compact = false,
}: {
  title: string;
  height?: number;
  compact?: boolean;
}) {
  const [main, ...words] = title.toLowerCase().split(" "),
    kind = words.join(" ");
  const bg =
    kind === "omelette"
      ? "#F7C4B0"
      : kind === "smoothie"
        ? "#FBD8CA"
        : kind === "toast" || kind === "pasta"
          ? "#F6DEAF"
          : kind.includes("rice") || kind.includes("skillet")
            ? "#F4C697"
            : "#CBE0C4";
  return (
    <View
      accessible={false}
      style={{ height, overflow: "hidden", backgroundColor: bg }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={compact ? "90 0 180 180" : "0 0 360 180"}
        preserveAspectRatio="xMidYMid meet"
      >
        {!compact && (
          <>
            <G transform="rotate(16 87 85)">
              <Rect
                x="38"
                y="-45"
                width="80"
                height="270"
                fill={cream}
                opacity={0.58}
              />
              {[54, 78, 102].map((x) => (
                <Path
                  key={x}
                  d={"M" + x + " -45v270"}
                  stroke="#fff"
                  strokeWidth={9}
                  opacity={0.47}
                />
              ))}
              {Array.from({ length: 10 }, (_, i) => (
                <Path
                  key={i}
                  d={"M38 " + (i * 24 - 27) + "h80"}
                  stroke="#fff"
                  strokeWidth={9}
                  opacity={0.45}
                />
              ))}
            </G>
            <G transform="rotate(10 74 95)">
              <Path
                d="M74 56V146"
                stroke="#808E82"
                strokeWidth={8}
                strokeLinecap="round"
              />
              <Path
                d="M65 29V51Q65 62 74 62T83 51V29M74 29V58"
                stroke={ink}
                fill="none"
                strokeWidth={4}
                strokeLinecap="round"
              />
            </G>
            <Sprig x={290} y={43} angle={48} scale={1.1} />
            <Slice name={main} x={297} y={132} angle={32} scale={1.28} />
            <Slice name={main} x={274} y={145} angle={-35} scale={0.86} />
          </>
        )}
        <Food main={main} kind={kind} />
      </Svg>
    </View>
  );
});
