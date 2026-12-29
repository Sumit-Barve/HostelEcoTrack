import { showDialog } from '@/lib/dialog';

export const toast = {
  success: (msg: string) => showDialog('✅ Success', msg),
  error:   (msg: string) => showDialog('❌ Error',   msg),
  info:    (msg: string) => showDialog('ℹ️ Info',    msg),
};
