import {useState} from 'react';
import {Text} from 'react-native';
import {CameraView,useCameraPermissions} from 'expo-camera';
import {Button} from './Button';
import {Input} from './Input';
import {Sheet} from './LocalTools';
import {Colors} from '@/lib/theme';
import {toast} from '@/lib/toast';
import {useStore} from '@/store/useStore';
export function Redeem() {
  const [open, setOpen] = useState(false),
    [scan, setScan] = useState(false),
    [code, setCode] = useState('');
  const [permission, request] = useCameraPermissions();
  const { busy, serverTask, fetchGlobalData } = useStore();
  function close() {
    setOpen(false);
    setCode('');
    setScan(false);
  }
  async function camera() {
    if (permission?.granted || (await request()).granted) setScan(true);
    else toast.error('Camera access unavailable. Enter the pickup code instead.');
  }
  async function redeem() {
    let detail = '';
    const result = await serverTask(async (api) => {
      const row = await api.redeem(code.trim());
      detail = row.title + ' × ' + row.quantity;
    });
    if (!result.success) return toast.error(result.error);
    close();
    toast.success('Collected · ' + detail);
    void fetchGlobalData();
  }
  return (
    <>
      <Button variant="outline" onPress={() => setOpen(true)}>
        Verify pickup
      </Button>
      {open && (
        <Sheet title="Verify pickup" onClose={close}>
          {scan ? (
            <>
              <CameraView
                style={{ height: 260 }}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => {
                  setScan(false);
                  setCode(data);
                }}
              />
              <Button variant="ghost" onPress={() => setScan(false)}>
                Stop scanning
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onPress={camera}>
                Scan QR
              </Button>
              <Input
                label="Pickup code"
                autoCapitalize="none"
                autoCorrect={false}
                value={code}
                onChangeText={setCode}
              />
              <Text style={{color:Colors.textSecondary,lineHeight:21}}>
                Confirm only when handing over the food. The code can be used once.
              </Text>
              <Button
                disabled={!/^WS1\.[A-Za-z0-9_-]{43}$/.test(code.trim()) || busy}
                onPress={redeem}
              >
                Confirm collection
              </Button>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
