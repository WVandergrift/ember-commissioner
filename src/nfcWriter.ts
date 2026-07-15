import { registerPlugin } from '@capacitor/core';

export type NfcAvailability = {
  supported: boolean;
  enabled: boolean;
};

export type NfcWriteResult = {
  url: string;
  capacity?: number;
};

interface CommissionerNfcPlugin {
  isAvailable(): Promise<NfcAvailability>;
  write(options: { url: string }): Promise<NfcWriteResult>;
  cancel(): Promise<void>;
}

export const CommissionerNfc = registerPlugin<CommissionerNfcPlugin>('CommissionerNfc');
