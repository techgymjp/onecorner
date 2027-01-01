// Android アプリ（Capacitor）で動いているか。Web 版では Capacitor がないので、何もしない
const cap = globalThis.Capacitor;
export const NATIVE = !!cap?.isNativePlatform?.();
export const plugin = (name) => (NATIVE && cap.Plugins?.[name]) || null;
