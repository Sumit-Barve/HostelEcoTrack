import React, { useState } from 'react';
import { View, TextInput, Text, StyleSheet, ViewStyle, TextInputProps } from 'react-native';
import { Colors, Radius, FontSize, Spacing } from '@/lib/theme';

interface Props extends TextInputProps { label?: string; error?: string; containerStyle?: ViewStyle }

export function Input({ label, error, containerStyle, style, ...props }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        style={[styles.input, focused && styles.focused, error && styles.hasError, style]}
        placeholderTextColor={Colors.textMuted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...props}
      />
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  label:    { color: Colors.textSecondary, fontSize: FontSize.sm, fontWeight: '500' },
  input:    { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.lg, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm + 4, fontSize: FontSize.md, color: Colors.textPrimary, minHeight: 50 },
  focused:  { borderColor: Colors.primary, backgroundColor: 'rgba(16,185,129,0.05)' },
  hasError: { borderColor: Colors.danger },
  error:    { color: Colors.textDanger, fontSize: FontSize.xs },
});
