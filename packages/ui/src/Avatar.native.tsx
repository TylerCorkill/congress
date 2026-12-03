import { useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { AVATAR_PX, initials, type AvatarProps } from './Avatar.types';
import { Text } from './native/Text';
import { maxScale, useTheme } from './native/theme';

// Member photo through expo-image (memory and disk cache, a fade-in), falling back to
// initials when there's no photo or it fails to load. Decorative, as on the web: the
// member's name is always next to it.
export { initials };
export type { AvatarProps };

export function Avatar({ url, name, size = 'md' }: AvatarProps) {
  const t = useTheme();
  const [failed, setFailed] = useState<string | null>(null);
  const px = AVATAR_PX[size];
  const box = { width: px, height: px, borderRadius: px / 2, backgroundColor: t.colors.border } as const;
  if (url && failed !== url)
    return (
      <Image
        source={{ uri: url }}
        style={box}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
        recyclingKey={url}
        onError={() => setFailed(url)}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    );
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
      <Text weight={700} tone="muted" maxFontSizeMultiplier={maxScale.tag}>
        {initials(name)}
      </Text>
    </View>
  );
}
