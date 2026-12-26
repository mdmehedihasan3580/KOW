/**
 * Zero-dependency bridge to Tauri v2 native Rust commands.
 * Automatically activates when KOW runs as a compiled Windows .exe.
 */

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauri(): TauriInternals | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals })
    .__TAURI_INTERNALS__;
  return candidate && typeof candidate.invoke === 'function' ? candidate : null;
}

export function isTauriDesktop(): boolean {
  return getTauri() !== null;
}

export async function invokeRust<T = unknown>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const tauri = getTauri();
  if (!tauri) {
    throw new Error('Desktop runtime not available.');
  }
  return tauri.invoke<T>(cmd, args);
}

/**
 * Copies text to the OS clipboard, restores focus to the previous active app,
 * and simulates Ctrl+V so text drops right where the cursor was blinking.
 */
export async function pasteTextAtCursor(text: string): Promise<boolean> {
  if (!isTauriDesktop() || !text.trim()) return false;
  try {
    await invokeRust('paste_text_at_cursor', { text });
    return true;
  } catch {
    return false;
  }
}
