import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Tells VoiceOver a result line that changed (not the words it first had): Android reads
// an accessibilityLiveRegion, iOS has none. '' (still loading) says nothing.
export function useAnnounce(text: string) {
  const said = useRef(text);
  useEffect(() => {
    if (said.current === text) return;
    said.current = text;
    if (text && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}
