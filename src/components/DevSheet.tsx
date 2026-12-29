import { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView } from 'react-native';
import { Colors } from '@/lib/theme';

type Props = PropsWithChildren<{ visible: boolean; onClose: () => void }>;

export function DevSheet({ visible, onClose, children }: Props) {
  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide" transparent statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: Colors.overlay }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
