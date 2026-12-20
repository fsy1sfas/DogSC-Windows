import Foundation

/// Single command boundary around the unmodified RecorderCore editor. Times
/// sent to the core are output seconds, including left/right trim boundaries.
struct TimelineRequest: Decodable {
    let timeline: ProjectTimeline
    let durations: [String:Double]
    let operations: [Operation]
    struct Operation: Decodable {
        let kind: String
        let id: UUID
        let other: UUID?
        let value: Double?
        let segments: [RecordingSegment]?
    }
    func apply() throws -> ProjectTimeline {
        typealias Edit = ProjectTimelineEditing
        let invalid = ProjectTimelineEditingError.invalidSourceSequence
        var clock: [UUID:Double] = [:]
        for (key,value) in durations {
            guard let id = UUID(uuidString:key), value.isFinite, value > 0 else {throw invalid}
            clock[id] = value
        }
        var t = timeline
        for op in operations {
            let v = op.value ?? 0
            switch op.kind {
            case "split":
                t = try Edit.splitPrimarySegment(in:t, atOutputTime:v, newRightSegmentID:op.id, sourceDurations:clock)
            case "in", "out":
                t = try Edit.trimPrimarySegment(in:t,segmentID:op.id,edge:op.kind == "in" ? .left : .right,
                    toOutputTime:v,sourceDurations:clock)
            case "speed":
                t = try Edit.settingPlaybackRate(v,for:op.id,in:t,sourceDurations:clock)
            case "remove":
                t = try Edit.removePrimarySegment(from:t,segmentID:op.id,sourceDurations:clock)
            case "move":
                guard let index = Int(exactly:v), index >= 0 else {throw invalid}
                t = try Edit.movePrimarySegment(in:t,segmentID:op.id,toIndex:index,sourceDurations:clock)
            case "merge":
                guard let next = op.other else {throw invalid}
                t = try Edit.mergeAdjacentPrimarySegments(in:t,previousSegmentID:op.id,nextSegmentID:next,sourceDurations:clock)
            case "insert":
                guard let inserted = op.segments else {throw invalid}
                t = try Edit.insertPrimarySegments(in:t,segments:inserted,atOutputTime:v,sourceDurations:clock)
            default: throw invalid
            }
        }
        try Edit.validate(t,sourceDurations:clock)
        return t
    }
}
