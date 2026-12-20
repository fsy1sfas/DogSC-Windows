#if os(Windows)
import Foundation
import WinSDK
// RecorderCore uses CryptoKit only to derive deterministic IDs for linked
// audio clips. Use the Windows CNG provider with the same input bytes.
enum SHA256 {
    static func hash(data: Data) -> [UInt8] {
        var algorithm: BCRYPT_ALG_HANDLE?
        let status = "SHA256".withCString(encodedAs: UTF16.self) {
            BCryptOpenAlgorithmProvider(&algorithm,$0,nil,0)
        }
        precondition(status == 0)
        defer { BCryptCloseAlgorithmProvider(algorithm,0) }
        var bytes = [UInt8](data)
        var digest = [UInt8](repeating:0,count:32)
        let count = UInt32(bytes.count)
        precondition(BCryptHash(algorithm,nil,0,&bytes,count,&digest,32) == 0)
        return digest
    }
}
#endif
