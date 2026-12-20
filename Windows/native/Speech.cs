using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Speech.Recognition;
using System.Speech.AudioFormat;
using System.Collections.Generic;
using System.Web.Script.Serialization;

// The renderer supplies an already mixed mono PCM track. Never opens a microphone.
class Speech {
    static int Main(string[] args) {
        Console.OutputEncoding = new UTF8Encoding(false);
        try {
            var engines = SpeechRecognitionEngine.InstalledRecognizers();
            if (args.Length > 0 && args[0] == "list") {
                foreach (var info in engines) Console.WriteLine(info.Culture.Name);
                return 0;
            }
            var choice = engines.FirstOrDefault(r => r.Culture.Name == (args.Length == 0 ? "zh-CN" : args[0]))
                         ?? engines.FirstOrDefault();
            if (choice == null) throw new Exception("本机没有可用的 Windows 语音识别语言包。");
            using (var engine = new SpeechRecognitionEngine(choice))
            using (var input = new MemoryStream()) {
                Console.OpenStandardInput().CopyTo(input);
                input.Position = 0;
                engine.LoadGrammar(new DictationGrammar());
                engine.EndSilenceTimeout = TimeSpan.FromMilliseconds(440);
                engine.EndSilenceTimeoutAmbiguous = TimeSpan.FromMilliseconds(750);
                engine.SetInputToAudioStream(input, new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
                var words = new List<object>();
                engine.SpeechRecognized += (sender,e)=>{
                    var r=e.Result;
                    if(r.Audio!=null && r.Text.Length>0)
                        words.Add(new { text=r.Text, start=r.Audio.AudioPosition.TotalSeconds,
                            end=r.Audio.AudioPosition.TotalSeconds+r.Audio.Duration.TotalSeconds, confidence=r.Confidence,
                            words=r.Words.Select(w=>{var part=r.GetAudioForWordRange(w,w);
                                return new {text=w.Text,start=r.Audio.AudioPosition.TotalSeconds+part.AudioPosition.TotalSeconds,
                                end=r.Audio.AudioPosition.TotalSeconds+part.AudioPosition.TotalSeconds+part.Duration.TotalSeconds};}).ToArray() });
                };
                Exception err=null;
                using (var done=new System.Threading.ManualResetEvent(false)) {
                    engine.RecognizeCompleted += (sender,e)=>{err=e.Error;done.Set();};
                    engine.RecognizeAsync(RecognizeMode.Multiple);
                    done.WaitOne();
                    if(err!=null) throw err;
                }
                Console.Write(new JavaScriptSerializer().Serialize(words));
                return 0;
            }
        } catch (Exception e) {Console.Error.WriteLine(e.Message);return 1;}
    }
}
