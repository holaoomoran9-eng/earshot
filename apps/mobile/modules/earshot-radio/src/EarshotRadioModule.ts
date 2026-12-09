import { NativeModule, requireNativeModule } from 'expo';

declare class EarshotRadioNativeModule extends NativeModule<Record<string, never>> {
  /** Health check used by the Diagnostics screen (M0). */
  ping(): string;
}

export default requireNativeModule<EarshotRadioNativeModule>('EarshotRadio');
