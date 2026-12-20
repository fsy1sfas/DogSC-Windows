import Foundation
#if os(Windows)
import WinSDK
#endif

// Binary frame rows keep long recordings out of JSON. All times are seconds.
// Usage: DogPlanner.exe < request.json > plan.bin
struct Request: Decodable {
    struct Effect: Decodable {
        let start, end, x, y, scale: Double
    }
    let duration, scale, transition: Double
    let fps: Int
    let events: [[Double]]
    let manual: [Effect]
    let auto, hideIdle: Bool
    let cursor: String
}
struct ResultHeader: Encodable {
    let count, fps, schema: Int
    let zones: [[Double]]
}
@main struct WindowsPlanner {
    static func main() {
        do {
            if let option = CommandLine.arguments.dropFirst().first {
                let encoder = JSONEncoder()
                encoder.dateEncodingStrategy = .iso8601
                encoder.outputFormatting = [.prettyPrinted,.sortedKeys,.withoutEscapingSlashes]
                if option == "--timeline" {
                    let input = FileHandle.standardInput.readDataToEndOfFile()
                    let request = try JSONDecoder().decode(TimelineRequest.self, from: input)
                    let updated = try request.apply()
                    FileHandle.standardOutput.write(try encoder.encode(updated))
                    return
                }
                var project = RecorderProject()
                if option == "--validate" {
                    let decoder = JSONDecoder()
                    decoder.dateDecodingStrategy = .iso8601
                    project = try decoder.decode(RecorderProject.self,from:FileHandle.standardInput.readDataToEndOfFile())
                    try ProjectValidator.validate(project)
                } else if option == "--template" {
                    project.media = .init(screen:.init(relativePath:"media/screen.mp4"))
                    project.timeline.subtitleCues = [.init(timing:.init(startTime:0,duration:1),text:"Sample")]
                    project.timeline.mosaicClips = [.init(timing:.init(startTime:0,duration:1))]
                    project.timeline.zoomClips = [.init(startTime:0,endTime:1)]
                    project.timeline.sourceSequence = .edited([.init(sourceStart:0,sourceDuration:1)])
                } else { exit(2) }
                FileHandle.standardOutput.write(try encoder.encode(project))
                return
            }
            let request = try JSONDecoder().decode(Request.self,from: FileHandle.standardInput.readDataToEndOfFile())
            try run(request)
        } catch {
            FileHandle.standardError.write(Data("DogSC planner: \(error)\n".utf8))
            exit(1)
        }
    }
    static func run(_ r: Request) throws {
        guard r.duration > 0, r.duration <= 24*3600, [30,60].contains(r.fps),
              let rate = OutputFrameRate(rawValue:r.fps) else { throw OutputFrameSchedule.Error.invalidDuration }
        var events = [PointerEventRecord]()
        for p in r.events where p.count == 4 && p[3] <= 2 && p[0] >= 0 && p[0] <= r.duration {
            events.append(.init(time:p[0],location:.init(x:p[1],y:p[2]),
                               kind:p[3] == 1 ? .leftClick : p[3] == 2 ? .rightClick : .move))
        }
        let map = try TimelineMap(sourceSequence:.fullRecording,sourceDurations:[RecordingSource.primaryID:r.duration])
        let track = ProjectPointerTrack(timelineMap:map,eventsBySource:[RecordingSource.primaryID:events])
        // The Mac recorder stops on a physical click that its planner removes.
        // Our hidden toolbar sends an IPC command, so represent that stop separately.
        events.append(.init(time:r.duration + 2,location:.init(x:0.5,y:0.5),kind:.leftClick))
        var clips = r.auto ? AutoZoomPlanner.makeAnimations(for:events, zoomScale:r.scale,
            transitionDuration:r.transition) : []
        clips += r.manual.map { e in
            ZoomAnimationClip(startTime:e.start,endTime:e.end,scale:e.scale,focus:.init(x:e.x,y:e.y),
                easing:.spring,enterDuration:r.transition,exitDuration:r.transition)
        }
        let zoom = ZoomAnimationTrack(clips, outputDuration:r.duration)
        var style = CursorStyle()
        style.hideWhenIdle = r.hideIdle
        let motion = MotionStyle(cursor:CursorMotionStyle(rawValue:r.cursor) ?? .smooth)
        let frames = try OutputFrameSchedule(duration:r.duration,frameRate:rate)
        let head = ResultHeader(count:frames.frameCount,fps:r.fps,schema:ProjectSchema.currentVersion,
            zones:clips.map{[$0.startTime,$0.endTime,$0.exitDuration,$0.focus.x,$0.focus.y,$0.scale]})
        let output = FileHandle.standardOutput
        var json = try JSONEncoder().encode(head)
        json.append(10)
        output.write(json)
        var rows = [Float]()
        for i in 0..<frames.frameCount {
            let t = Double(i) / Double(r.fps)
            let clip = zoom.activeClip(at:t)
            let auto = clip.flatMap { c in c.origin == .automatic ? track.automaticCameraFocus(at:t,clip:c,motion:motion) : nil }
            let pointer = track.evaluation(at:t,motion:motion,style:style,automaticEntry:clip).cursor
            let sample = zoom.sample(at:t,motion:motion,automaticFocus:auto)
            let transform = ZoomViewportTransform.make(from:sample,covering:.init(x:0,y:0,width:1,height:1))
            rows.append(Float(transform.scale))
            rows.append(Float(transform.translation.x))
            rows.append(Float(transform.translation.y))
            rows.append(Float(pointer?.location.x ?? -1))
            rows.append(Float(pointer?.location.y ?? -1))
            rows.append(Float(pointer?.clickPhase?.progress ?? -1))
            rows.append(Float(pointer?.rotationRadians ?? 0))
            rows.append(Float(pointer?.pressScale ?? 1))
            if rows.count >= 32768 || i == frames.frameCount-1 {
                rows.withUnsafeBytes { output.write(Data($0)) }
                rows.removeAll(keepingCapacity:true)
            }
        }
    }
}
