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
    let recordingCuts: [Double]?
    let manual: [Effect]
    let auto, hideIdle: Bool
    let cursor: String
}
struct ResultHeader: Encodable {
    let count, fps, schema: Int
    let zones: [[Double]]
}
// Batch oracle for the Windows canvas. All geometry is evaluated by the
// upstream FrameSceneEvaluator, including adaptive portrait/landscape chrome.
struct ChromeRequest: Decodable {
    let width, height, aspect, padding, frameScale: Double
    let toolbarScale: Double?
    let style: ScreenFrameStyle
    func evaluate() -> [Double] {
        var project = RecorderProject()
        project.canvas.applyScreenFrameStyle(style)
        project.canvas.padding = padding * 10.8
        project.canvas.screenFrameScale = frameScale
        if let toolbarScale { project.canvas.screenFrameToolbarScale = toolbarScale }
        let screen = FrameSceneEvaluator.scene(project:project, time:3, outputDuration:10,
            canvasSize:.init(width:width,height:height),sourceAspectRatio:aspect).screen
        func rect(_ r:CompositionRect) -> [Double] { [r.x,r.y,r.width,r.height] }
        switch screen.decoration {
        case .none: return rect(screen.finalRect)
        case let .chrome(c):
            return rect(c.contentRect) + rect(c.outerRect) + [c.outerCornerRadius,c.contentCornerRadius,c.toolbarRect.height]
        }
    }
}
@main struct WindowsPlanner {
    static func main() {
        do {
            if let option = CommandLine.arguments.dropFirst().first {
                let encoder = JSONEncoder()
                encoder.dateEncodingStrategy = .iso8601
                encoder.outputFormatting = [.prettyPrinted,.sortedKeys,.withoutEscapingSlashes]
                if option == "--chrome" {
                    let input = FileHandle.standardInput.readDataToEndOfFile()
                    let requests = try JSONDecoder().decode([ChromeRequest].self,from:input)
                    FileHandle.standardOutput.write(try encoder.encode(requests.map { $0.evaluate() }))
                    return
                }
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
        // JS has already retimed event times and applied per-occurrence
        // exclusions. Give each recording run its own clock again. A shot in
        // A cannot borrow B's first click or pointer position at the cut.
        var bounds = [0.0]
        for point in r.recordingCuts ?? [] where point > bounds.last! + 0.00001 && point < r.duration - 0.00001 {
            bounds.append(point)
        }
        bounds.append(r.duration)
        var segments = [RecordingSegment]()
        var durations = [Foundation.UUID:Double]()
        var grouped = [Foundation.UUID:[PointerEventRecord]]()
        var offset = 0
        for index in 0..<(bounds.count - 1) {
            let a = bounds[index], b = bounds[index+1], d = b - a
            let source = index == 0 ? RecordingSource.primaryID : Foundation.UUID()
            durations[source] = d
            segments.append(RecordingSegment(sourceStart:0,sourceDuration:d,sourceID:source))
            var local = [PointerEventRecord]()
            while offset < events.count && events[offset].time < b {
                let event = events[offset]
                local.append(.init(time:max(0,event.time-a),location:event.location,kind:event.kind))
                offset += 1
            }
            grouped[source] = local
        }
        let map = try TimelineMap(sourceSequence:.edited(segments),sourceDurations:durations)
        let track = ProjectPointerTrack(timelineMap:map,eventsBySource:grouped)
        // The Windows toolbar is excluded from the source. Add a synthetic
        // stop per recording for the original planner's stop-click removal.
        for (id,d) in durations {
            grouped[id, default:[]].append(.init(time:d + 2,location:.init(x:0.5,y:0.5),kind:.leftClick))
        }
        var clips = r.auto ? AutoZoomPlanner.makeAnimations(in:map,eventsBySource:grouped,zoomScale:r.scale,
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
