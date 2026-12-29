import { Alert, AlertButton, Platform } from 'react-native';

// React Native Web does not implement native confirmation callbacks.
export function showDialog(title: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  const prompt = [title, message].filter(Boolean).join('\n');
  if (!buttons) return window.alert(prompt);
  const action = buttons.find((button) => button.style !== 'cancel');
  if (window.confirm(prompt)) action?.onPress?.();
}
