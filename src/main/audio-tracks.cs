using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// Sound for clips, each source on its own track, all on one time line: the whole computer, the game, the microphone,
// Discord, music players and web browsers. Windows 10 2004 and newer can record one program's sound ("process
// loopback"); older Windows gives the whole computer and the microphone only.
// Writes 48 kHz 16-bit PCM to standard output: TRACKS stereo tracks interleaved (TRACKS * 2 channels), 100 ms behind.
public static class IceAudio {
  public const int RATE = 48000;
  public const int TRACKS = 6; // 0 everything, 1 game, 2 microphone, 3 Discord, 4 music, 5 browser
  const int RING = RATE * 2;
  const int DELAY = RATE * 3 / 20; // 150 ms: room for packets that come late, so none is cut

  [StructLayout(LayoutKind.Sequential)]
  struct WaveFormat { public ushort tag, channels; public uint rate, bytesPerSecond; public ushort blockAlign, bits, extra; }

  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int flow, int mask, out IMMDeviceCollection devices);
    int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
  }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceCollection { int GetCount(out int count); int Item(int index, out IMMDevice device); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid id, int context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object client);
    int OpenPropertyStore(int access, out IPropertyStore store);
  }
  [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore { int GetCount(out int count); int GetAt(int index, out PropertyKey key); int GetValue(ref PropertyKey key, out PropVariant value); }
  [StructLayout(LayoutKind.Sequential)] struct PropertyKey { public Guid id; public int pid; }
  [StructLayout(LayoutKind.Explicit)] struct PropVariant { [FieldOffset(0)] public ushort type; [FieldOffset(8)] public IntPtr pointer; [FieldOffset(8)] public int size; [FieldOffset(16)] public IntPtr data; }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator { }

  [Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioClient {
    int Initialize(int shareMode, uint flags, long bufferDuration, long periodicity, ref WaveFormat format, IntPtr session);
    int GetBufferSize(out uint frames);
    int GetStreamLatency(out long latency);
    int GetCurrentPadding(out uint frames);
    int IsFormatSupported(int shareMode, IntPtr format, out IntPtr closest);
    int GetMixFormat(out IntPtr format);
    int GetDevicePeriod(out long period, out long minimum);
    int Start();
    int Stop();
    int Reset();
    int SetEventHandle(IntPtr handle);
    int GetService(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object service);
  }
  [Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioCaptureClient {
    int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong position, out ulong qpc);
    int ReleaseBuffer(uint frames);
    int GetNextPacketSize(out uint frames);
  }
  [Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IActivateAudioInterfaceAsyncOperation { int GetActivateResult(out int result, [MarshalAs(UnmanagedType.IUnknown)] out object face); }
  [Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IActivateAudioInterfaceCompletionHandler { int ActivateCompleted(IActivateAudioInterfaceAsyncOperation operation); }
  [Guid("94ea2b94-e9cc-49e0-c0ff-ee64ca8f5b90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IAgileObject { }

  public class Activated : IActivateAudioInterfaceCompletionHandler, IAgileObject {
    public readonly ManualResetEvent done = new ManualResetEvent(false);
    public object client; public int result;
    public int ActivateCompleted(IActivateAudioInterfaceAsyncOperation operation) {
      object face; operation.GetActivateResult(out result, out face); client = face; done.Set(); return 0;
    }
  }
  [DllImport("Mmdevapi.dll", ExactSpelling = true, PreserveSig = false)]
  static extern void ActivateAudioInterfaceAsync([MarshalAs(UnmanagedType.LPWStr)] string path, ref Guid id, IntPtr parameters, IActivateAudioInterfaceCompletionHandler handler, out IActivateAudioInterfaceAsyncOperation operation);

  static Guid AudioClientId = new Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2");
  static Guid CaptureClientId = new Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317");
  const uint LOOPBACK = 0x00020000, EVENTS = 0x00040000, AUTOCONVERT = 0x80000000, GOOD_RESAMPLING = 0x08000000;

  // ---- One track: samples placed by the time Windows gives them, read 100 ms later. ----
  class Track {
    public readonly short[] ring = new short[RING * 2];
    public long at = -1;
    public float volume = 1;
  }
  static readonly Track[] tracks = new Track[TRACKS];
  static readonly object gate = new object();
  static long emitted;
  static long startTicks;

  static long Now() { return (long)(Stopwatch.GetTimestamp() * (10000000.0 / Stopwatch.Frequency)); }
  static long FrameOf(long ticks) { return (ticks - startTicks) * RATE / 10000000; }

  // Mixes into the track (several programs can share one: Discord's windows, two browsers).
  static void Put(int index, IntPtr data, int frames, bool silent, long ticks, Dictionary<int, long> places, int source) {
    if (frames <= 0) return;
    long wanted = FrameOf(ticks > 0 ? ticks : Now());
    lock (gate) {
      Track track = tracks[index];
      long place;
      // Packets follow one another without gaps. Their times wobble (the whole computer's sound is read every few
      // milliseconds), and moving a packet for a small wobble tears the wave: a click. Only a real break (a pause, more
      // than 100 ms) moves the place.
      if (!places.TryGetValue(source, out place) || Math.Abs(wanted - place) > RATE / 10) place = wanted;
      long skip = Math.Max(0, emitted - place);
      for (long frame = skip; frame < frames; frame++) {
        long slot = ((place + frame) % RING) * 2;
        if (place + frame >= emitted + RING) break;
        if (silent) continue;
        for (int channel = 0; channel < 2; channel++) {
          int value = track.ring[slot + channel] + Marshal.ReadInt16(data, (int)((frame * 2 + channel) * 2));
          track.ring[slot + channel] = (short)Math.Max(-32768, Math.Min(32767, value));
        }
      }
      places[source] = place + frames;
    }
  }

  static WaveFormat Pcm() {
    WaveFormat format = new WaveFormat();
    format.tag = 1; format.channels = 2; format.rate = RATE; format.bits = 16; format.blockAlign = 4; format.bytesPerSecond = RATE * 4; format.extra = 0;
    return format;
  }

  // Reads one capture client until it fails; returns so the caller can try again later.
  static void Pump(IAudioClient client, int index, bool events, Dictionary<int, long> places, int source, Func<bool> keep) {
    object service;
    Marshal.ThrowExceptionForHR(client.GetService(ref CaptureClientId, out service));
    IAudioCaptureClient capture = (IAudioCaptureClient)service;
    AutoResetEvent ready = null;
    if (events) { ready = new AutoResetEvent(false); Marshal.ThrowExceptionForHR(client.SetEventHandle(ready.SafeWaitHandle.DangerousGetHandle())); }
    Marshal.ThrowExceptionForHR(client.Start());
    try {
      while (keep()) {
        if (events) ready.WaitOne(100); else Thread.Sleep(10);
        uint packet;
        while (capture.GetNextPacketSize(out packet) == 0 && packet > 0) {
          IntPtr data; uint frames, flags; ulong position, qpc;
          int result = capture.GetBuffer(out data, out frames, out flags, out position, out qpc);
          if (result != 0) throw new COMException("GetBuffer", result);
          Put(index, data, (int)frames, (flags & 2) != 0, (long)qpc, places, source);
          capture.ReleaseBuffer(frames);
        }
      }
    } finally { client.Stop(); }
  }

  static IAudioClient Device(int flow, string name) {
    IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)new DeviceEnumerator();
    IMMDevice device = null;
    if (!string.IsNullOrEmpty(name)) {
      IMMDeviceCollection list;
      enumerator.EnumAudioEndpoints(flow, 1, out list);
      int count; list.GetCount(out count);
      for (int at = 0; at < count && device == null; at++) {
        IMMDevice item; list.Item(at, out item);
        if (string.Equals(FriendlyName(item), name, StringComparison.OrdinalIgnoreCase)) device = item;
      }
    }
    if (device == null) Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(flow, 0, out device));
    object client;
    Marshal.ThrowExceptionForHR(device.Activate(ref AudioClientId, 23, IntPtr.Zero, out client));
    return (IAudioClient)client;
  }

  static string FriendlyName(IMMDevice device) {
    IPropertyStore store;
    if (device.OpenPropertyStore(0, out store) != 0) return "";
    PropertyKey key = new PropertyKey(); key.id = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"); key.pid = 14;
    PropVariant value;
    if (store.GetValue(ref key, out value) != 0 || value.type != 31) return "";
    return Marshal.PtrToStringUni(value.pointer) ?? "";
  }

  /** The microphones, one name per line. */
  public static void Microphones() {
    IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)new DeviceEnumerator();
    IMMDeviceCollection list;
    enumerator.EnumAudioEndpoints(1, 1, out list);
    int count; list.GetCount(out count);
    for (int at = 0; at < count; at++) { IMMDevice item; list.Item(at, out item); Console.WriteLine(FriendlyName(item)); }
  }

  static IAudioClient ProcessClient(int pid) {
    // AUDIOCLIENT_ACTIVATION_PARAMS: process loopback of the program and the programs it started.
    IntPtr parameters = Marshal.AllocHGlobal(12);
    Marshal.WriteInt32(parameters, 0, 1);
    Marshal.WriteInt32(parameters, 4, pid);
    Marshal.WriteInt32(parameters, 8, 0);
    IntPtr variant = Marshal.AllocHGlobal(24);
    for (int at = 0; at < 24; at += 4) Marshal.WriteInt32(variant, at, 0);
    Marshal.WriteInt16(variant, 0, 65); // VT_BLOB
    Marshal.WriteInt32(variant, 8, 12);
    Marshal.WriteIntPtr(variant, 16, parameters);
    try {
      Activated handler = new Activated();
      IActivateAudioInterfaceAsyncOperation operation;
      ActivateAudioInterfaceAsync("VAD\\Process_Loopback", ref AudioClientId, variant, handler, out operation);
      if (!handler.done.WaitOne(5000)) throw new TimeoutException("process loopback");
      Marshal.ThrowExceptionForHR(handler.result);
      IAudioClient client = (IAudioClient)handler.client;
      WaveFormat format = Pcm();
      Marshal.ThrowExceptionForHR(client.Initialize(0, LOOPBACK | EVENTS | AUTOCONVERT | GOOD_RESAMPLING, 2000000, 0, ref format, IntPtr.Zero));
      return client;
    } finally { Marshal.FreeHGlobal(variant); Marshal.FreeHGlobal(parameters); }
  }

  static void Forever(string what, ThreadStart body) {
    Thread thread = new Thread(() => {
      while (true) {
        try { body(); } catch (Exception error) { Console.Error.WriteLine(what + ": " + error.Message); }
        Thread.Sleep(3000);
      }
    });
    thread.IsBackground = true;
    thread.SetApartmentState(ApartmentState.MTA);
    thread.Start();
  }

  // The first process of each program family (its own parent is another program), so the whole tree is heard once.
  static List<int> Roots(string[] names) {
    List<int> found = new List<int>();
    HashSet<string> wanted = new HashSet<string>(names, StringComparer.OrdinalIgnoreCase);
    Dictionary<int, string> nameOf = new Dictionary<int, string>();
    foreach (Process process in Process.GetProcesses()) { if (wanted.Contains(process.ProcessName)) nameOf[process.Id] = process.ProcessName; process.Dispose(); }
    foreach (KeyValuePair<int, string> entry in nameOf) {
      int parent = ParentOf(entry.Key);
      string parentName;
      if (!(nameOf.TryGetValue(parent, out parentName) && string.Equals(parentName, entry.Value, StringComparison.OrdinalIgnoreCase))) found.Add(entry.Key);
    }
    return found;
  }

  [StructLayout(LayoutKind.Sequential)] struct BasicInformation { public IntPtr a, b, c, d, id, parent; }
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr process, int kind, ref BasicInformation info, int size, out int length);
  static int ParentOf(int pid) {
    try {
      using (Process process = Process.GetProcessById(pid)) {
        BasicInformation info = new BasicInformation(); int length;
        if (NtQueryInformationProcess(process.Handle, 0, ref info, Marshal.SizeOf(info), out length) != 0) return 0;
        return info.parent.ToInt32();
      }
    } catch { return 0; }
  }

  // Each program family on its own reader; new ones are picked up every few seconds.
  static void Programs(int index, string[] names) {
    Dictionary<int, Thread> heard = new Dictionary<int, Thread>();
    Thread watcher = new Thread(() => {
      while (true) {
        foreach (int pid in Roots(names)) {
          if (heard.ContainsKey(pid)) continue;
          int target = pid;
          Thread reader = new Thread(() => {
            Dictionary<int, long> places = new Dictionary<int, long>();
            try {
              IAudioClient client = ProcessClient(target);
              Pump(client, index, true, places, target, () => { try { using (Process.GetProcessById(target)) return true; } catch { return false; } });
            } catch (Exception error) { Console.Error.WriteLine("track " + index + " pid " + target + ": " + error.Message); }
            lock (heard) heard.Remove(target);
          });
          reader.IsBackground = true;
          reader.SetApartmentState(ApartmentState.MTA);
          lock (heard) heard[pid] = reader;
          reader.Start();
        }
        Thread.Sleep(4000);
      }
    });
    watcher.IsBackground = true;
    watcher.Start();
  }

  /// <param name="game">the game's process id (0: none)</param>
  /// <param name="microphone">a microphone's name, "" for the default one, "-" for none</param>
  public static void Run(int game, string microphone) {
    for (int at = 0; at < TRACKS; at++) tracks[at] = new Track();
    startTicks = Now();
    bool programs = Environment.OSVersion.Version.Build >= 19041;
    Forever("everything", () => {
      IAudioClient client = Device(0, null);
      WaveFormat format = Pcm();
      Marshal.ThrowExceptionForHR(client.Initialize(0, LOOPBACK | AUTOCONVERT | GOOD_RESAMPLING, 2000000, 0, ref format, IntPtr.Zero));
      Pump(client, 0, false, new Dictionary<int, long>(), 0, () => true);
    });
    if (microphone != "-") Forever("microphone", () => {
      IAudioClient client = Device(1, microphone);
      WaveFormat format = Pcm();
      Marshal.ThrowExceptionForHR(client.Initialize(0, AUTOCONVERT | GOOD_RESAMPLING, 2000000, 0, ref format, IntPtr.Zero));
      Pump(client, 2, false, new Dictionary<int, long>(), 0, () => true);
    });
    if (programs) {
      if (game > 0) Forever("game", () => {
        IAudioClient client = ProcessClient(game);
        Pump(client, 1, true, new Dictionary<int, long>(), game, () => true);
      });
      Programs(3, new[] { "Discord", "DiscordPTB", "DiscordCanary", "Vesktop", "TeamSpeak", "ts3client_win64", "Mumble" });
      Programs(4, new[] { "Spotify", "AppleMusic", "iTunes", "TIDAL", "Deezer", "foobar2000", "AIMP", "MusicBee", "winamp", "YouTube Music", "Amazon Music" });
      Programs(5, new[] { "chrome", "msedge", "firefox", "opera", "brave", "vivaldi", "arc" });
    }
    // Writes what is 100 ms old, every 10 ms, track after track for each moment.
    Stream output = Console.OpenStandardOutput();
    byte[] buffer = new byte[RATE * TRACKS * 4];
    while (true) {
      Thread.Sleep(10);
      long until = FrameOf(Now()) - DELAY;
      int count = 0;
      lock (gate) {
        if (until <= emitted) continue;
        if (until - emitted > RATE) emitted = until - RATE;
        for (long frame = emitted; frame < until; frame++) {
          long slot = (frame % RING) * 2;
          for (int track = 0; track < TRACKS; track++) {
            short[] ring = tracks[track].ring;
            for (int channel = 0; channel < 2; channel++) {
              short value = ring[slot + channel];
              ring[slot + channel] = 0;
              buffer[count++] = (byte)value;
              buffer[count++] = (byte)(value >> 8);
            }
          }
        }
        emitted = until;
      }
      try { output.Write(buffer, 0, count); output.Flush(); } catch { return; }
    }
  }
}
