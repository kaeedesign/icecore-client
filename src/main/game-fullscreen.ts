// Fullscreen that clips can record. A game that takes the screen over (exclusive fullscreen) gives Desktop Duplication
// nothing, so while clips are on the game runs in borderless fullscreen instead, like Lunar Client does:
// - Versions with the ICECORE client's WindowMixin do it themselves (F11 included).
// - 26.2 and newer have Minecraft's own "Exclusive Fullscreen" option: it is turned off.
// - Everything else (1.7.10 to 1.12.2, vanilla, other loaders) starts windowed, and the launcher takes the frame off the
//   window and stretches it over its screen once it appears. Pressing F11 there still takes the screen over.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeShared } from './shared-options';

/** loader-version pairs whose ICECORE client makes fullscreen borderless itself. */
const MIXIN = new Set([
  ...['1.16.5', '1.17.1', '1.18.2', '1.19.2', '1.19.4', '1.20.1', '1.20.4', '1.20.6', '1.21.1', '1.21.4', '1.21.5', '1.21.8', '1.21.10', '1.21.11', '26.1.2'].map((version) => `fabric-${version}`),
  'forge-1.21.1', 'forge-1.21.11', 'neoforge-1.21.1', 'neoforge-1.21.11',
]);

function newerOrSame(version: string, than: string) {
  const a = version.split(/[.-]/).map(Number);
  const b = than.split(/[.-]/).map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const left = a[index] ?? 0;
    const right = b[index] ?? 0;
    if (Number.isNaN(left) || Number.isNaN(right)) return false;
    if (left !== right) return left > right;
  }
  return true;
}

/** Before the game starts. Returns true when the launcher must make the window borderless once it appears. */
export async function prepareFullscreen(folder: string, version: string, loader: string): Promise<boolean> {
  if (MIXIN.has(`${loader}-${version}`)) return false;
  if (/^\d+\.\d+/.test(version) && newerOrSame(version, '26.2')) {
    await writeShared(folder, { exclusiveFullscreen: 'false' });
    return false;
  }
  const options = await readFile(join(folder, 'options.txt'), 'utf8').catch(() => '');
  if (!/^fullscreen:true\s*$/m.test(options)) return false;
  await writeShared(folder, { fullscreen: 'false' });
  return true;
}

/** Takes the frame off a window and stretches it over the screen it is on. `sourceId` is desktopCapturer's "window:<hwnd>:0". */
export function makeBorderless(sourceId: string) {
  const handle = /^window:(\d+):/.exec(sourceId)?.[1];
  if (!handle) return;
  const script = `
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class B {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int l, t, r, b; }
  [StructLayout(LayoutKind.Sequential)] public struct M { public int size; public R monitor; public R work; public int flags; }
  [DllImport("user32.dll")] static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
  [DllImport("user32.dll")] static extern IntPtr SetWindowLongPtr(IntPtr h, int i, IntPtr v);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, int f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref M i);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  public static void Go(long value) {
    IntPtr h = new IntPtr(value);
    long style = GetWindowLongPtr(h, -16).ToInt64();
    style &= ~(0x00C00000L | 0x00040000L | 0x00020000L | 0x00010000L | 0x00080000L);
    SetWindowLongPtr(h, -16, new IntPtr(style));
    M info = new M(); info.size = Marshal.SizeOf(typeof(M));
    GetMonitorInfo(MonitorFromWindow(h, 2), ref info);
    SetWindowPos(h, IntPtr.Zero, info.monitor.l, info.monitor.t, info.monitor.r - info.monitor.l, info.monitor.b - info.monitor.t, 0x0020 | 0x0040);
  }
}
'@
[B]::Go(${Number(handle)})`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, stdio: 'ignore' });
  child.on('error', () => undefined);
}

/**
 * A window that covers its screen exactly is shown by the graphics driver straight on the screen (independent flip),
 * like exclusive fullscreen: Desktop Duplication then keeps losing the screen, and every new start makes the driver
 * switch again, which the game feels as a stutter (OpenGL on NVIDIA at high refresh rates does this all the time).
 * One more row of pixels, hidden below the screen's edge, keeps the window composed by Windows: it looks the same and
 * can be recorded without breaks. `sourceId` is desktopCapturer's "window:<hwnd>:0"; the place is in screen pixels.
 */
export function keepComposed(sourceId: string, place: { left: number; top: number; right: number; bottom: number }) {
  const handle = /^window:(\d+):/.exec(sourceId)?.[1];
  if (!handle) return;
  const size = [place.left, place.top, place.right - place.left, place.bottom - place.top + 1].map((value) => Math.round(value));
  const script = `
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class C {
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
}
'@
[void][C]::SetProcessDpiAwarenessContext([IntPtr]-4)
[void][C]::SetWindowPos([IntPtr]${Number(handle)}, [IntPtr]::Zero, ${size.join(', ')}, 0x0004 -bor 0x0010 -bor 0x0200)`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, stdio: 'ignore' });
  child.on('error', () => undefined);
}
