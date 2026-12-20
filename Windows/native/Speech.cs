using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Speech.Recognition;
using System.Speech.Synthesis;
using System.Speech.AudioFormat;
using System.Collections.Generic;
using System.Web.Script.Serialization;

// The renderer supplies an already mixed mono PCM track. Never opens a microphone.
class Speech {
    static int Main(string[] args) {
        Console.OutputEncoding = new UTF8Encoding(false);
        try {
            if (args.Length == 2 && args[0] == "narrate") {
                string text;
                using (var reader = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8)) text=reader.ReadToEnd().Trim();
                if (text.Length<1 || text.Length>1600) throw new Exception("请提供 1 至 1600 字的旁白。");
                using(var synth=new SpeechSynthesizer())
                using(var dest=new FileStream(args[1],FileMode.CreateNew,FileAccess.Write)) {
                    var voices=synth.GetInstalledVoices().Where(v=>v.Enabled).Select(v=>v.VoiceInfo);
                    var choiceVoice=voices.FirstOrDefault(v=>v.Culture.Name=="zh-CN") ?? voices.FirstOrDefault();
                    if(choiceVoice==null)throw new Exception("请先安装本机语音包");
                    synth.SelectVoice(choiceVoice.Name);
                    synth.SetOutputToWaveStream(dest);
                    synth.Speak(text);
                    synth.SetOutputToNull();
                }
                return 0;
            }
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
