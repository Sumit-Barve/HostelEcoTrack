import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Colors, Radius } from '@/lib/theme';

interface Props { children: React.ReactNode; style?: StyleProp<ViewStyle>; accent?: boolean }

export function Card({ children, style, accent }: Props) {
  return (
    <View style={[styles.card, accent && styles.accent, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderRadius: Radius.xl, padding: 16, borderWidth: 1, borderColor: Colors.border },
  accent: { borderColor: Colors.primaryDim },
});
