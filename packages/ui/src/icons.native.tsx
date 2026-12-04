import { View } from 'react-native';

// The web's stroke icons (icons.tsx: 16px box, 2px round strokes) drawn with Views, so the
// library needs no SVG renderer. Decorative: the control carries the name.

type IconProps = { color: string; size?: number; className?: string };

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/** ⌄ : two strokes meeting at the bottom (an L rotated 45°). */
export function ChevronDown({ color, size = 16 }: IconProps) {
  const arm = size * 0.42;
  return (
    <View {...hidden} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: arm,
          height: arm,
          marginTop: -arm * 0.45,
          borderRightWidth: 2,
          borderBottomWidth: 2,
          borderColor: color,
          borderBottomRightRadius: 1,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

/** ✓ : a short and a long stroke (an L rotated 45°, taller than wide). */
export function Check({ color, size = 16, strokeWidth = 2 }: IconProps & { strokeWidth?: number }) {
  return (
    <View {...hidden} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.32,
          height: size * 0.62,
          marginTop: -size * 0.12,
          borderRightWidth: strokeWidth,
          borderBottomWidth: strokeWidth,
          borderColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

/** × : two crossed strokes. */
export function Close({ color, size = 16 }: IconProps) {
  const bar = { position: 'absolute', width: size * 0.72, height: 2, borderRadius: 1, backgroundColor: color } as const;
  return (
    <View {...hidden} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[bar, { transform: [{ rotate: '45deg' }] }]} />
      <View style={[bar, { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
}
