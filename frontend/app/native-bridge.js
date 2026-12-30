// Zero-dependency bridge to the native Android BachatNative Capacitor plugin.
// Safe no-op / web fallback when running in a standard desktop or mobile browser.

function getPlugin() {
  if (typeof window === "undefined") return null;
  return window.Capacitor?.Plugins?.BachatNative || null;
}

export function isNativeAndroid() {
  if (typeof window === "undefined") return false;
  return Boolean(window.Capacitor?.isNativePlatform?.() || getPlugin());
}

export async function syncNativeWidgets(payload) {
  const plugin = getPlugin();
  if (!plugin?.syncWidgets) return false;
  try {
    await plugin.syncWidgets(payload);
    return true;
  } catch {
    return false;
  }
}

export async function openAssistantSettings() {
  const plugin = getPlugin();
  if (!plugin?.openAssistantSettings) return false;
  try {
    await plugin.openAssistantSettings();
    return true;
  } catch {
    return false;
  }
}

export async function pinHomeWidget(widget) {
  const plugin = getPlugin();
  if (!plugin?.pinWidget) return false;
  try {
    const res = await plugin.pinWidget({ widget });
    return Boolean(res?.requested ?? true);
  } catch {
    return false;
  }
}

export async function shareToWhatsApp(text) {
  const plugin = getPlugin();
  if (plugin?.shareToWhatsApp) {
    try {
      await plugin.shareToWhatsApp({ text });
      return "whatsapp";
    } catch {
      /* fall through to web intent */
    }
  }
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "BachatCopilot", text });
      return "share";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  if (typeof window !== "undefined") {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    return "web";
  }
  return "none";
}

export async function consumeSharedIntent() {
  const plugin = getPlugin();
  if (!plugin?.getSharedIntent) return null;
  try {
    const res = await plugin.getSharedIntent();
    return res?.text || res?.uri ? res : null;
  } catch {
    return null;
  }
}
