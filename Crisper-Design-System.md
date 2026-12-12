# Crisper Design System

A mobile design system for **Crisper** (Expo / React Native + NestJS).
Goal: a fresh, warm, playful look that feels like a helpful kitchen friend, with smooth native-feeling motion.

---

## 1. Principles

1. **Fresh and warm.** Cream backgrounds, leaf green actions, tomato highlights. Never cold or clinical.
2. **Scan first.** The camera is the main action. It is always one tap away.
3. **Expiry is the visual language.** Green, amber, red rings are learned in under a minute and used everywhere.
4. **Motion with meaning.** Animation explains what happened (an item flew into the pantry), it is never decoration.
5. **Quiet by default.** Rounded shapes, generous spacing, one primary action per screen.
6. **Accessible always.** Color never carries meaning alone, motion can be reduced, touch targets are large.

---

## 2. Color

### 2.1 Brand and surface tokens

| Token | Light | Dark | Used for |
|---|---|---|---|
| `bg` | `#FBF7EF` (cream) | `#0F1712` | Screen background |
| `surface` | `#FFFFFF` | `#17221B` | Cards, sheets |
| `surfaceRaised` | `#FFFFFF` | `#1F2E25` | Floating tab bar, popovers |
| `border` | `#D9D4C7` | `#2C4034` | Hairlines, ring track |
| `text` | `#1E2A22` (ink) | `#EAF2EC` | Primary text |
| `textSecondary` | `#4A5A50` | `#9DB0A3` | Supporting text, captions |
| `primary` | `#2FA463` (leaf) | `#4CC585` | Main buttons, active states |
| `onPrimary` | `#0F1712` | `#0F1712` | Text/icons on primary |
| `accent` | `#FF6B4A` (tomato) | `#FF8366` | Highlights, match badge, "Cook this" |
| `onAccent` | `#1E2A22` | `#0F1712` | Text on accent |

### 2.2 Expiry colors (signature)

| State | Token | Hex | Rule |
|---|---|---|---|
| Fresh | `expiry.fresh` | `#2FA463` | 4 or more days left |
| Soon | `expiry.soon` | `#F5A623` | 2 to 3 days left |
| Urgent | `expiry.urgent` | `#D64550` | Expires today or tomorrow |
| Expired | `expiry.expired` | `#D64550` | Separate section, past dates only. Exclude from badges and recipes. |

Always pair the color with a label such as `1d`, `3d`, or "Today" so the state is readable without color.

### 2.3 Tab bar colors

| Token | Light | Dark |
|---|---|---|
| `tab.inactive` | `#6B7A70` | `#9DB0A3` |
| `tab.activePillBg` | `#E3F4EA` | `#4CC585` |
| `tab.activePillFg` | `#1E7A47` | `#0F1712` |
| `tab.badgeBg` | `#D64550` | `#D64550` |
| `tab.badgeFg` | `#FFFFFF` | `#FFFFFF` |

### 2.4 Usage rules

- One primary button per screen. Tomato is for secondary emphasis, not a second primary.
- Check contrast for every text and background pairing before shipping, in both modes.
- Dark mode must be designed, not auto-inverted: use the dark tokens above.

---

## 3. Typography

| Role | Font | Weight | Size / line height |
|---|---|---|---|
| Display | Fraunces | 500 | 36 / 42 |
| Title | Fraunces | 500 | 28 / 34 |
| Heading | Fraunces | 500 | 20 / 26 |
| Body | DM Sans | 400 | 16 / 24 |
| Body strong | DM Sans | 500 | 16 / 24 |
| Label | DM Sans | 500 | 14 / 20 |
| Caption | DM Sans | 400 | 12 / 16 |

- **Fraunces** (warm serif) gives the app a "food magazine" personality. Use it for titles and recipe names only.
- **DM Sans** is used for all UI text, buttons, and numbers.
- Load with `@expo-google-fonts/fraunces` and `@expo-google-fonts/dm-sans`.
- Support system font scaling. Test at 130 percent.
- Sentence case everywhere ("Scan my fridge", not "Scan My Fridge").

---

## 4. Layout tokens

### Spacing (4pt grid)

`4 · 8 · 12 · 16 · 24 · 32 · 48`

- Screen horizontal padding: **16**
- Card inner padding: **12 to 16**
- Gap between cards: **10 to 12**

### Radius

| Token | Value | Used for |
|---|---|---|
| `sm` | 12 | Inputs, small tiles |
| `md` | 20 | Cards, chips |
| `lg` | 28 | Buttons, sheets |
| `pill` | 999 | Badges, active tab pill, floating tab bar |

### Elevation

Soft and low-contrast. Prefer a 0.5px border plus a very light shadow over heavy shadows.

| Level | Used for | Style |
|---|---|---|
| 0 | Screens | None |
| 1 | Cards | Border only |
| 2 | Floating tab bar, bottom sheets | Light shadow plus border |
| 3 | Modals | Medium shadow, dimmed backdrop |

### Touch targets

Minimum **48 x 48**. Where the visual is smaller (for example the 42px tab icons), extend the hit area with `hitSlop`.

---

## 5. Motion

Define animations once and reuse everywhere. Implemented with **Reanimated 4**.

### Durations

| Token | ms |
|---|---|
| `fast` | 120 |
| `base` | 220 |
| `slow` | 400 |
| `hero` | 700 |

### Springs

| Token | Config | Used for |
|---|---|---|
| `snappy` | damping 18, stiffness 220 | Button press, toggles |
| `gentle` | damping 20, stiffness 120 | Sheets, cards, tab pill slide |
| `bouncy` | damping 10, stiffness 180 | Ingredient pop-in, badge pop |

### Rules

- Every tap: haptic (light) plus scale to **0.97**.
- Lists stagger in at **40ms** per item (cap at 8 items).
- Scan button press scales to **0.94**.
- Screen transitions: shared-element for recipe image to detail.
- **Reduced motion:** replace movement with a simple 120ms fade. No springs, no parallax, no pulsing.

### Haptics

| Event | Haptic |
|---|---|
| Button / tab press | Light impact |
| Ingredient detected | Light impact, once per item (throttled) |
| Recipe saved (swipe) | Success notification |
| Item marked used / deleted | Medium impact |
| Scan failed | Error notification |

---

## 5A. Animation catalog

Every animation in the app, with its trigger, timing, haptic, and reduced-motion fallback. Use tokens from section 5. Do not invent new timings in screens.

### 5A.1 Catalog

| # | Animation | Trigger | What moves | Timing | Haptic | Reduced motion |
|---|---|---|---|---|---|---|
| 1 | Button press | Touch down / up | Scale 1 to 0.97 and back | `snappy` spring | Light | Opacity 0.85, no scale |
| 2 | Tab pill slide | Tab change | Pill translateX and width to the new tab, label fades in | Pill `gentle`, label `base` | Light | Instant move, 120ms fade |
| 3 | Tab icon bounce | Tab change | Icon scale 0.9 to 1 | `bouncy` spring | Light | None |
| 4 | Tab bar hide / show | Scroll down / up | Bar translateY by its height plus inset | `gentle` spring | None | 120ms fade |
| 5 | Badge pop | Expiring count changes | Badge scale 0 to 1.15 to 1 | `bouncy` spring | None | Fade in |
| 6 | Scan laser sweep | Camera open | Line moves top to bottom, loops | 1600ms linear, 20 percent fade at both ends | None | Static line at center |
| 7 | Detection pop-in | Item detected | Box and chip scale 0.6 to 1, opacity 0 to 1 | `bouncy`, 80ms stagger | Light, throttled to once per 120ms | 120ms fade |
| 8 | Fly to pantry | Confirmation saved | Each selected chip follows an arc to the Pantry tab icon, shrinks to 0.3 | 500ms ease-in-out, 60ms stagger | Success on arrival | Chips fade out, badge updates |
| 9 | Pantry tab react | Chips arrive | Icon bounce, badge count ticks up | `bouncy` | Light | Badge updates only |
| 10 | List stagger | Screen or list mounts | Row translateY 12 to 0, opacity 0 to 1 | `base`, 40ms stagger, max 8 rows | None | All rows fade together |
| 11 | ExpiryRing fill | Mount, value change | Progress from 0 (or old value) to new value | `slow` 400ms ease-out | None | 120ms |
| 12 | ExpiryRing color change | State fresh to soon to urgent | Stroke color crossfade | `base` | None | Instant |
| 13 | Urgent pulse | Item is urgent | Ring scale 1 to 1.04 and back, loops | 1600ms ease-in-out | None | No pulse |
| 14 | Swipe card | Pan gesture | Card follows finger, rotates up to 12 degrees, "Save" or "Skip" stamp fades in | Gesture driven, release uses `snappy` | Success on save, light on skip | Buttons replace swipe, tap to save or skip |
| 15 | Card exit | Swipe past threshold | Card flies off screen, next card scales 0.95 to 1 | `base` | See above | Fade out |
| 16 | Shared element | Tap recipe | Image expands from card to detail header | `slow` 400ms with `gentle` | Light | Cross-fade |
| 17 | Bottom sheet | Open / close / drag | Sheet translateY, backdrop opacity | Sheet `gentle`, backdrop `base` | Light on snap | Fade only |
| 18 | Toast | Event | Slides up 24 above tab bar, fades in, auto-dismiss at 3s | `snappy` in, `base` out | None | Fade only |
| 19 | Skeleton shimmer | Loading over 300ms | Highlight band sweeps across | 1200ms linear loop | None | Static, no shimmer |
| 20 | Save moment | Recipe saved | Bookmark icon pops, Saved tab icon bounces | `bouncy` | Success | Color change only |
| 21 | Mascot loops | Empty state, success, onboarding | Idle, happy, thinking Lottie or Rive loops | Per file, under 100 KB | None | Static first frame |
| 22 | Scan button press | Touch | Scale to 0.94, then camera modal opens | `snappy`, modal `slow` | Medium | 120ms fade into camera |

### 5A.2 Scan sequence choreography (the hero moment)

| Time (ms) | Event |
|---|---|
| 0 | Photo captured. Shutter haptic (medium). Frame corners tighten. |
| 0 to 200 | Laser line fades in at top. |
| 200 to 1800 | Laser sweeps down while the backend scans. Progress text updates ("Looking at your shelves..."). |
| As results arrive | Bounding boxes pop in with `bouncy`, 80ms stagger. Chips appear in a tray at the bottom. |
| Results done | Laser fades out (200ms). Show the editable review list. Leave detections below 50% unselected. Wait for explicit confirmation and a successful save before starting the following timings. |
| Saved +400 | Confirmed chips fly in an arc to the Pantry tab icon (500ms, 60ms stagger). |
| Saved +900 | Pantry icon bounces, badge reflects the new count of eligible items. Success haptic. |
| Saved +1200 | Camera modal closes, Pantry list staggers in. New rows get a brief green highlight that fades over 600ms. |

If the scan takes longer than 3 seconds, keep the laser looping and show a friendly line of text. If it fails, shake the frame once (translateX, 3 oscillations, 240ms) with an error haptic, and show the retry message.

### 5A.3 Gesture rules (swipe cards)

- Save threshold: 35 percent of screen width, or velocity above 800 px/s.
- Rotation: `translateX / screenWidth * 12` degrees, clamped.
- Below threshold on release: spring back with `snappy`.
- Show the "Save" stamp (primary color) on the right and "Skip" stamp (textSecondary) on the left, opacity driven by drag distance.
- Always offer buttons as an alternative (accessibility and reduced motion).

### 5A.4 Performance rules

- Animate only `transform` and `opacity` where possible. Avoid animating width, height, or layout properties in lists.
- Run animations on the UI thread with Reanimated worklets. No animation logic through React state.
- Use Skia for the laser, glow, and particles. Keep to one Skia canvas per screen.
- Limit concurrent animated items to about 12 on screen. Stagger the rest.
- Target 60fps on a mid-range Android phone. Profile before adding new effects.

### 5A.5 Reduced motion

Read the system setting with `useReducedMotion()` from Reanimated. When on:

- Replace springs and movement with 120ms fades.
- Stop all loops (laser, urgent pulse, shimmer, mascot).
- Keep haptics (they are not visual motion), unless the user turned them off in Profile.

### 5A.6 Code snippets

Shared reduced-motion helper:

```ts
import { useReducedMotion } from 'react-native-reanimated';
import { duration } from './tokens';

export function useMotion() {
  const reduced = useReducedMotion();
  return { reduced, fade: duration.fast };
}
```

Press scale hook (buttons, cards, tab icons):

```ts
import { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { springs } from './tokens';

export function usePressScale(to = 0.97) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => {
      scale.value = withSpring(to, springs.snappy);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    },
    onPressOut: () => {
      scale.value = withSpring(1, springs.snappy);
    },
  };
}
```

Tab pill slide:

```ts
const x = useSharedValue(0);
const w = useSharedValue(pillWidth);

useEffect(() => {
  x.value = withSpring(tabLayouts[activeIndex].x, springs.gentle);
  w.value = withSpring(tabLayouts[activeIndex].width, springs.gentle);
}, [activeIndex]);

const pillStyle = useAnimatedStyle(() => ({
  width: w.value,
  transform: [{ translateX: x.value }],
}));
```

ExpiryRing progress (react-native-svg):

```tsx
import Animated, { useSharedValue, useAnimatedProps, withTiming, Easing } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const R = 26;
const C = 2 * Math.PI * R;

export function ExpiryRing({ remaining, color }: { remaining: number; color: string }) {
  const { reduced, fade } = useMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(remaining, {
      duration: reduced ? fade : 400,
      easing: Easing.out(Easing.cubic),
    });
  }, [remaining]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: C * (1 - progress.value),
  }));

  return (
    <Svg width={64} height={64} viewBox="0 0 64 64">
      <Circle cx={32} cy={32} r={R} stroke="#D9D4C7" strokeWidth={7} fill="none" />
      <AnimatedCircle
        cx={32} cy={32} r={R}
        stroke={color} strokeWidth={7} fill="none" strokeLinecap="round"
        strokeDasharray={C}
        animatedProps={animatedProps}
        transform="rotate(-90 32 32)"
      />
    </Svg>
  );
}
```

`remaining` is a number from 0 to 1 (remaining shelf life).

### 5A.7 Animation checklist

- [ ] Every animation uses a token (duration or spring), not a custom number
- [ ] Each animation has a reduced-motion fallback
- [ ] Loops stop when the screen is not focused
- [ ] No animation blocks input (the user can always tap through)
- [ ] Tested on a real mid-range Android device at 60fps

---

## 6. Iconography and imagery

- One icon set with rounded strokes (Phosphor or Lucide). Do not mix sets.
- Icon sizes: 16, 20, 24. Tab icons are 22.
- Photography: real food, bright natural light. Or flat illustrations. Never mix both on one screen.
- Ingredient icons or emoji appear in `IngredientChip`.

---

## 7. Components

### 7.1 Button

| Variant | Background | Text | Notes |
|---|---|---|---|
| Primary | `primary` | `onPrimary` | One per screen |
| Accent | `accent` | `onAccent` | "Cook this" |
| Secondary | Transparent, 1px `primary` border | `text` | |
| Ghost | Transparent | `textSecondary` | Low emphasis |

Height 48, radius 28, horizontal padding 18, label 14/500. States: default, pressed (scale 0.97), loading (spinner replaces label, width stays fixed), disabled (avoid, prefer responding on tap with a message).

### 7.2 IngredientChip

Pill with icon, name, optional quantity. Height 32, radius 20, `surface` background with 0.5px `border`. Pops in with the `bouncy` spring. Tap opens the edit sheet.

### 7.3 ExpiryRing (signature)

- Size 52 (list) or 64 (detail). Stroke 7, round caps, starts at 12 o'clock.
- Track uses `border`. Progress is the remaining shelf life (remaining days divided by total shelf life).
- Color follows the expiry rules in 2.2.
- Center label: days left (`1d`) or an icon.
- Animates from full to current value on mount (`slow`, ease-out). Color crossfades when the state changes.
- Accessibility label: "Spinach, expires in 1 day".

### 7.4 RecipeCard

Image area on top, name in Fraunces 15 to 16, time with clock icon, **match badge** (accent pill, for example `95%`). Radius 20. Supports swipe: right to save, left to skip, with spring physics and haptics.

### 7.5 FloatingTabBar

Five tabs: **Pantry · Recipes · Scan · Saved · Profile**

| Property | Value |
|---|---|
| Position | Floating, inset 12 from left, right, and bottom (plus safe area) |
| Height | 64 |
| Radius | 32 (pill) |
| Background | `surfaceRaised` with 0.5px `border` |
| Padding | 10 horizontal |
| Icon size | 22 |
| Active tab | Pill, height 42, horizontal padding 14, shows icon and label (13/500), colors from 2.3 |
| Inactive tabs | Icon only, 42 x 42, color `tab.inactive`, hitSlop to reach 48 |
| Scan button | Center, 58 x 58 circle, `primary` fill, camera icon 24, **raised 30 above center**, 5px ring in `bg` color to create a cutout look |
| Badge (Pantry) | 18px circle, `tab.badgeBg`, count of items expiring within 3 days, hidden at 0, shows `9+` above 9 |

**Behavior**
- Active pill slides between tabs with `gentle` spring. Label fades in at `base`.
- Press: haptic light plus icon scale 0.9 then spring back.
- Scan opens the camera as a **full-screen modal**, not a normal tab screen.
- Hide on scroll down, show on scroll up (translateY with `gentle`).
- Add bottom padding to screen content equal to bar height plus 24 so nothing is covered.

**Accessibility**
- Each tab: `accessibilityRole="tab"`, selected state, label ("Pantry, 2 items expiring soon").
- Scan: label "Scan your fridge", role button.

### 7.6 ScanOverlay

Full-screen camera with a corner frame, an animated **laser line** sweeping top to bottom (Skia), and bounding boxes that pop in with `bouncy` as items are detected. Detected items then fly into the Pantry tab icon (shared position animation). Shows progress text ("Found 6 items") and a capture button using the Scan button style.

### 7.7 BottomSheet

Radius 28 on top corners, drag handle 36 x 4, snap points 40 percent and 90 percent, `gentle` spring, dimmed backdrop. Used for editing ingredients and filters.

### 7.8 EmptyState

Mascot (Lottie or Rive) plus a title, one line of body text, and one verb button. Example: "Your pantry is empty" / "Scan your fridge to see what you can cook." / [Scan my fridge].

### 7.9 Toast and Skeleton

- **Toast:** appears above the tab bar, slides up with `snappy`, auto-dismisses after 3s. Sentence case, no exclamation marks.
- **Skeleton:** shimmer on `surface` at 1.2s loop. Used for any content that takes more than 300ms.

---

## 8. Mascot

A small friendly character (smiling tomato or fridge). Used in empty states, scan success, and onboarding. Provide idle, happy, and thinking loops. Keep file size small (Lottie under 100 KB per animation). Respect reduced motion by showing the static first frame.

---

## 9. Content and voice

- Friendly, short, plain words. "Use your spinach tomorrow", not "Spinach nearing end of shelf life".
- Sentence case. Contractions are fine.
- Buttons start with a verb and are 4 words or fewer.
- Errors say what happened and what to do: "Couldn't read that photo. Try more light."
- No "please", no "successfully", no exclamation marks in system messages.

---

## 10. Accessibility checklist

- [ ] Text and icon contrast verified in light and dark
- [ ] Expiry state always has a text label, not only color
- [ ] Touch targets are at least 48 x 48
- [ ] Reduced motion setting respected (fade only)
- [ ] Screen reader labels on rings, tabs, and the Scan button
- [ ] Works at 130 percent font scale without clipping
- [ ] Camera permission and failure states have clear messages

---

## 11. Implementation

### 11.1 Tokens file (`packages/ui/tokens.ts`)

```ts
export const palette = {
  light: {
    bg: '#FBF7EF', surface: '#FFFFFF', surfaceRaised: '#FFFFFF',
    border: '#D9D4C7', text: '#1E2A22', textSecondary: '#4A5A50',
    primary: '#2FA463', onPrimary: '#0F1712',
    accent: '#FF6B4A', onAccent: '#1E2A22',
    tab: { inactive: '#6B7A70', pillBg: '#E3F4EA', pillFg: '#1E7A47' },
  },
  dark: {
    bg: '#0F1712', surface: '#17221B', surfaceRaised: '#1F2E25',
    border: '#2C4034', text: '#EAF2EC', textSecondary: '#9DB0A3',
    primary: '#4CC585', onPrimary: '#0F1712',
    accent: '#FF8366', onAccent: '#0F1712',
    tab: { inactive: '#9DB0A3', pillBg: '#4CC585', pillFg: '#0F1712' },
  },
} as const;

export const expiry = { fresh: '#2FA463', soon: '#F5A623', urgent: '#D64550', expired: '#D64550' } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 12, md: 20, lg: 28, pill: 999 } as const;

export const duration = { fast: 120, base: 220, slow: 400, hero: 700 } as const;
export const springs = {
  snappy: { damping: 18, stiffness: 220 },
  gentle: { damping: 20, stiffness: 120 },
  bouncy: { damping: 10, stiffness: 180 },
} as const;

export const tabBar = {
  height: 64, inset: 12, radius: 32,
  pillHeight: 42, scanSize: 58, scanRaise: 30, scanRing: 5, badge: 18,
} as const;

export const typography = {
  display: { fontFamily: 'Fraunces_500Medium', fontSize: 36, lineHeight: 42 },
  title:   { fontFamily: 'Fraunces_500Medium', fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: 'Fraunces_500Medium', fontSize: 20, lineHeight: 26 },
  body:    { fontFamily: 'DMSans_400Regular',  fontSize: 16, lineHeight: 24 },
  label:   { fontFamily: 'DMSans_500Medium',   fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: 'DMSans_400Regular',  fontSize: 12, lineHeight: 16 },
} as const;

export function expiryState(daysLeft: number) {
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 1) return 'urgent';
  if (daysLeft <= 3) return 'soon';
  return 'fresh';
}
```

### 11.2 Suggested folder structure

```
packages/ui/
  tokens.ts
  theme.ts            # useTheme() picks light or dark palette
  components/
    Button.tsx
    IngredientChip.tsx
    ExpiryRing.tsx
    RecipeCard.tsx
    FloatingTabBar.tsx
    ScanOverlay.tsx
    BottomSheet.tsx
    EmptyState.tsx
    Toast.tsx
    Skeleton.tsx
  gallery/            # in-app component gallery screen
```

### 11.3 Expo Router wiring

- Use a `(tabs)` layout with a custom `tabBar={(props) => <FloatingTabBar {...props} />}`.
- Order the routes: `pantry`, `recipes`, `scan` (opens as modal), `saved`, `profile`.
- Build the sliding pill and press animations with Reanimated shared values.

### 11.4 Component gallery

Add a hidden dev screen that shows every component in light and dark, in every state. Use it for visual checks and as a portfolio showcase.

---

## 12. Quality checklist before release

- [ ] All colors, spacing, radius, and motion come from tokens (no hardcoded values in screens)
- [ ] Every interactive element has a pressed state and a haptic
- [ ] Every loading state has a skeleton, every empty state has a mascot and a next action
- [ ] Light and dark mode reviewed on a real device
- [ ] Animations hold 60fps on a mid-range Android phone
- [ ] Reduced motion tested

