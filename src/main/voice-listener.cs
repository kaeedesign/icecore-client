using System;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Speech.AudioFormat;
using System.Speech.Recognition;
using System.Threading;

// Sound from the microphone the player chose, sent by the launcher (16 kHz, 16-bit mono) through a named pipe.
public class LauncherMic : Stream {
  private readonly Stream inner;
  public LauncherMic(Stream source) { inner = source; }
  public override bool CanRead { get { return true; } }
  public override bool CanSeek { get { return false; } }
  public override bool CanWrite { get { return false; } }
  public override long Length { get { return -1; } }
  public override long Position { get { return 0; } set { } }
  public override void Flush() { }
  public override long Seek(long offset, SeekOrigin origin) { return 0; }
  public override void SetLength(long value) { }
  public override void Write(byte[] buffer, int offset, int count) { }
  // Always the whole amount asked for: the speech engine takes a shorter read as the end of the sound.
  public override int Read(byte[] buffer, int offset, int count) {
    int filled = 0;
    while (filled < count) {
      int got = inner.Read(buffer, offset + filled, count - filled);
      // The launcher closed: so does this.
      if (got <= 0) Environment.Exit(0);
      filled += got;
    }
    return filled;
  }
}

// Listens for "<name> <command>" and "hey <name>"; after "hey <name>" one free sentence (Windows dictation) as a guess.
public static class LauncherListener {
  private static SpeechRecognitionEngine engine;
  private static Grammar fixedPhrases;
  private static Grammar talk;
  private static Grammar other;
  private static string[] wake;
  private static string bareName = "";
  private static Timer quiet;
  private static readonly object gate = new object();

  private static void Say(string line) { lock (gate) { Console.Out.WriteLine(line); Console.Out.Flush(); } }

  public static void Run(string pipe, string[] phrases, string[] wakePhrases, string name) {
    bareName = (name ?? "").Trim().ToLowerInvariant();
    wake = wakePhrases.Select(phrase => phrase.ToLowerInvariant()).ToArray();
    var info = SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(entry => entry.Culture.Name.StartsWith("en-")) ?? SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault();
    if (info == null) { Say("NORECOGNIZER"); Environment.Exit(2); }
    engine = new SpeechRecognitionEngine(info);
    var builder = new GrammarBuilder(new Choices(phrases)) { Culture = info.Culture };
    fixedPhrases = new Grammar(builder) { Name = "fixed" };
    engine.LoadGrammar(fixedPhrases);
    if (wake.Length > 0) {
      try { talk = new DictationGrammar { Name = "talk", Enabled = false }; engine.LoadGrammar(talk); } catch { talk = null; }
    }
    // Everything else that is said (talking to friends, on stream, in Polish, to yourself) lands here and is ignored.
    // Without it Windows squeezes any sentence into the closest phrase it knows, so chatter woke the island.
    try { other = new DictationGrammar { Name = "other" }; engine.LoadGrammar(other); } catch { other = null; }
    var sound = new NamedPipeClientStream(".", pipe, PipeDirection.In);
    sound.Connect(10000);
    engine.SetInputToAudioStream(new LauncherMic(sound), new SpeechAudioFormatInfo(16000, AudioBitsPerSample.Sixteen, AudioChannel.Mono));
    engine.SpeechRecognized += (sender, args) => Heard(args.Result);
    quiet = new Timer(_ => EndTalk(null), null, Timeout.Infinite, Timeout.Infinite);
    engine.RecognizeAsync(RecognizeMode.Multiple);
    Say("READY");
    Thread.Sleep(Timeout.Infinite);
  }

  private static bool Listening { get { return talk != null && talk.Enabled; } }

  private static void EndTalk(string text) {
    if (!Listening) return;
    talk.Enabled = false;
    fixedPhrases.Enabled = true;
    if (other != null) other.Enabled = true;
    quiet.Change(Timeout.Infinite, Timeout.Infinite);
    Say(text == null ? "SLEEP" : "TALK:" + text);
  }

  private static void Heard(RecognitionResult result) {
    if (result == null) return;
    if (Listening) {
      if (result.Grammar.Name == "talk" && result.Confidence >= 0.25) EndTalk(result.Text);
      return;
    }
    // Ordinary speech, also a sentence that only mentions its name ("Howard did this…"): not for the island.
    if (result.Grammar.Name != "fixed") return;
    var text = result.Text.ToLowerInvariant();
    // Only "hey <name>" (said to it, as its own phrase) wakes it, and only when Windows is fairly sure; the name itself
    // must be clear too.
    if (wake.Contains(text)) {
      if (result.Confidence < 0.6) return;
      var name = result.Words.Count > 0 ? result.Words[result.Words.Count - 1] : null;
      if (name != null && name.Confidence < 0.5) return;
      if (talk != null) { fixedPhrases.Enabled = false; if (other != null) other.Enabled = false; talk.Enabled = true; quiet.Change(8000, Timeout.Infinite); }
      Say("WAKE");
      return;
    }
    // The name on its own: the launcher uses it only to carry on a conversation already started with "hey <name>".
    if (bareName.Length > 0 && text == bareName) { if (result.Confidence >= 0.6) Say("NAME"); return; }
    if (result.Confidence >= 0.75) Say("HEARD:" + result.Text);
  }
}
