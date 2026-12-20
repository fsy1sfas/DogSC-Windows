import Foundation
enum WindowsWave {
    static func write(_ left: [Float], _ right: [Float], to url: URL) throws {
        var stereo=[Int16]()
        stereo.reserveCapacity(left.count * 2)
        for i in left.indices {
            stereo.append(Int16(min(1,max(-1,left[i])) * 32767))
            stereo.append(Int16(min(1,max(-1,right[i])) * 32767))
        }
        let bytes=UInt32(stereo.count * 2)
        let header:[UInt32]=[0x46464952,36+bytes,0x45564157,0x20746d66,16,0x00020001,48000,192000,0x00100004,0x61746164,bytes]
        var data = header.withUnsafeBytes { Data($0) }
        stereo.withUnsafeBytes { data.append(contentsOf:$0) }
        try data.write(to:url,options:.withoutOverwriting)
    }
}
@main struct Utilities {
    static func main(){
        do{
            if CommandLine.arguments.count==2 && CommandLine.arguments[1]=="catalog" {
                let data = try JSONSerialization.data(withJSONObject:AgentToolCatalog.mcpToolDictionaries(),options:[.prettyPrinted,.sortedKeys,.withoutEscapingSlashes])
                FileHandle.standardOutput.write(data)
            }else if CommandLine.arguments.count==3 && CommandLine.arguments[1]=="sound" {
                let events=try JSONDecoder().decode([SoundSynth.Event].self, from:FileHandle.standardInput.readDataToEndOfFile())
                let url=URL(fileURLWithPath:CommandLine.arguments[2])
                try SoundSynth.render(events,to:url)
            }else {exit(2)}
        }catch{
            FileHandle.standardError.write(Data(error.localizedDescription.utf8))
            exit(1)
        }
    }
}
