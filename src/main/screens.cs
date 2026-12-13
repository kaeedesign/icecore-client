using System;
using System.Runtime.InteropServices;
using System.Threading;

// Where things are on the screens, in real pixels, for recording one window or one screen with Desktop Duplication.
public static class IceScreens {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int x, y; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct OutputDesc {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name;
    public Rect place; public int attached; public int rotation; public IntPtr monitor;
  }

  [Guid("7b7166ec-21c7-44ae-b21a-c9ae321ae369"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDXGIFactory { void a(); void b(); void c(); void d(); int EnumAdapters(uint index, out IDXGIAdapter adapter); }
  [Guid("2411e7e1-12ac-4ccf-bd14-9798e8534dc0"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDXGIAdapter { void a(); void b(); void c(); void d(); int EnumOutputs(uint index, out IDXGIOutput output); }
  [Guid("ae02eedb-c735-4690-8d52-5a8dc20213aa"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDXGIOutput { void a(); void b(); void c(); void d(); int GetDesc(out OutputDesc desc); }

  [DllImport("dxgi.dll")] static extern int CreateDXGIFactory1(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object factory);
  [DllImport("user32.dll")] static extern IntPtr SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect rect);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);

  static void Aware() {
    // Real pixels on every screen, whatever its scale.
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4)) != IntPtr.Zero) return; } catch { }
    try { SetProcessDPIAware(); } catch { }
  }

  /** The screens Desktop Duplication records, in its order: "index|left|top|right|bottom" per line. */
  public static void Outputs() {
    Aware();
    Guid id = new Guid("770aae78-f26f-4dba-a829-253c83d1b387");
    object made;
    if (CreateDXGIFactory1(ref id, out made) != 0) return;
    IDXGIFactory factory = (IDXGIFactory)made;
    IDXGIAdapter adapter;
    if (factory.EnumAdapters(0, out adapter) != 0) return;
    for (uint index = 0; index < 16; index++) {
      // Past the last screen the call fails (as an exception here).
      try {
        IDXGIOutput output;
        if (adapter.EnumOutputs(index, out output) != 0) break;
        OutputDesc desc;
        if (output.GetDesc(out desc) != 0) continue;
        Console.WriteLine(index + "|" + desc.place.left + "|" + desc.place.top + "|" + desc.place.right + "|" + desc.place.bottom);
      } catch (COMException) { break; }
    }
  }

  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window, uint command);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out int value, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out Rect value, int size);
  [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
  [DllImport("gdi32.dll")] static extern int CombineRgn(IntPtr target, IntPtr one, IntPtr two, int mode);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr item);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);

  static bool Bounds(IntPtr window, out Rect rect) {
    // The frame as drawn (without the invisible resize border).
    if (DwmGetWindowAttribute(window, 9, out rect, Marshal.SizeOf(typeof(Rect))) == 0) return true;
    return GetWindowRect(window, out rect);
  }

  /** Whether any part of the window can be seen: not minimized, not hidden, not fully covered by windows above it. */
  static bool Seen(IntPtr window) {
    if (!IsWindowVisible(window) || IsIconic(window)) return false;
    Rect own;
    if (!Bounds(window, out own) || own.right <= own.left || own.bottom <= own.top) return false;
    IntPtr left = CreateRectRgn(own.left, own.top, own.right, own.bottom);
    IntPtr cover = CreateRectRgn(0, 0, 0, 0);
    try {
      for (IntPtr above = GetWindow(window, 3); above != IntPtr.Zero; above = GetWindow(above, 3)) {
        if (!IsWindowVisible(above) || IsIconic(above)) continue;
        int cloaked;
        if (DwmGetWindowAttribute(above, 14, out cloaked, 4) == 0 && cloaked != 0) continue;
        // See-through windows (overlays, the clock's pop-ups) cover nothing.
        if ((GetWindowLong(above, -20) & 0x00000020) != 0) continue;
        Rect other;
        if (!Bounds(above, out other) || other.right <= other.left || other.bottom <= other.top) continue;
        IntPtr piece = CreateRectRgn(other.left, other.top, other.right, other.bottom);
        CombineRgn(cover, cover, piece, 2);
        DeleteObject(piece);
      }
      // What is left of the window once everything above is taken away.
      return CombineRgn(left, left, cover, 4) != 1;
    } finally { DeleteObject(left); DeleteObject(cover); }
  }

  /** "seen" or "unseen" whenever it changes, checked every second, until the window closes. */
  public static void Seeing(long handle) {
    Aware();
    IntPtr window = new IntPtr(handle);
    string last = null;
    while (IsWindow(window)) {
      string now = Seen(window) ? "seen" : "unseen";
      if (now != last) { Console.WriteLine(now); Console.Out.Flush(); last = now; }
      Thread.Sleep(1000);
    }
  }

  /** The inside of a window on the screen, written again whenever it changes: "left|top|right|bottom" or "hidden"; "gone" at the end. */
  public static void Watch(long handle) {
    Aware();
    IntPtr window = new IntPtr(handle);
    uint owner;
    GetWindowThreadProcessId(window, out owner);
    Console.WriteLine("pid " + owner);
    string last = null;
    while (IsWindow(window)) {
      string now = "hidden";
      Rect inside;
      if (IsWindowVisible(window) && !IsIconic(window) && GetClientRect(window, out inside) && inside.right > 0 && inside.bottom > 0) {
        Point corner = new Point();
        ClientToScreen(window, ref corner);
        now = corner.x + "|" + corner.y + "|" + (corner.x + inside.right) + "|" + (corner.y + inside.bottom);
      }
      if (now != last) { Console.WriteLine(now); Console.Out.Flush(); last = now; }
      Thread.Sleep(500);
    }
    Console.WriteLine("gone");
  }
}
