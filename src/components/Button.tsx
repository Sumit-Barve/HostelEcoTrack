import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle } from 'react-native';
import { Colors, Radius, FontSize, FontWeight } from '@/lib/theme';

type Variant = 'primary' | 'outline' | 'danger' | 'ghost' | 'accent';
type Size = 'sm' | 'md' | 'lg';

interface Props {
  onPress?: () => void;
  children: React.ReactNode;
  variant?: Variant;
  size?: Size;
  isLoading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}

const BG:   Record<Variant, string> = { primary: '#047857', outline: 'transparent', danger: Colors.dangerDim, ghost: Colors.surfaceLight, accent: Colors.accentDim };
const TXT:  Record<Variant, string> = { primary: '#fff', outline: Colors.textSecondary, danger: Colors.danger, ghost: Colors.textPrimary, accent: Colors.accent };
const BORD: Record<Variant, string | undefined> = { primary: undefined, outline: Colors.border, danger: 'rgba(239,68,68,0.3)', ghost: undefined, accent: 'rgba(251,191,36,0.3)' };
const PH:   Record<Size, number> = { sm: 14, md: 20, lg: 24 };
const PV:   Record<Size, number> = { sm: 7,  md: 12, lg: 15 };
const FS:   Record<Size, number> = { sm: FontSize.sm, md: FontSize.md, lg: FontSize.lg };

export function Button({ onPress, children, variant='primary', size='md', isLoading, disabled, style }: Props) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{disabled: !!(disabled || isLoading), busy: !!isLoading}}
      onPress={onPress}
      disabled={disabled || isLoading}
      activeOpacity={0.75}
      style={[
        styles.base,
        { backgroundColor: BG[variant], paddingHorizontal: PH[size], paddingVertical: PV[size] },
        BORD[variant] && { borderWidth: 1, borderColor: BORD[variant] },
        (disabled || isLoading) && { opacity: 0.5 },
        style,
      ]}
    >
      {isLoading
        ? <ActivityIndicator color={variant === 'primary' ? '#fff' : Colors.primary} size="small" />
        : typeof children === 'string'
          ? <Text style={[styles.text, { color: TXT[variant], fontSize: FS[size] }]}>{children}</Text>
          : children}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 44, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  text: { flexShrink: 1, textAlign: 'center', fontWeight: FontWeight.semibold },
});
