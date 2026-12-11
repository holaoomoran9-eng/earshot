import XCTest
@testable import EarshotNowPlayingCore

final class ReadingTests: XCTestCase {
  func testTrimsTextAndConvertsSecondsToMilliseconds() {
    let r = NowPlayingReading.make(
      title: "  Song \n", artist: " Band ", album: "", durationSeconds: 200.5,
      positionSeconds: 12.25, isPlaying: true)
    XCTAssertEqual(r["title"] as? String, "Song")
    XCTAssertEqual(r["artist"] as? String, "Band")
    XCTAssertNil(r["album"] as? String)
    XCTAssertEqual(r["durationMs"] as? Double, 200_500)
    XCTAssertEqual(r["positionMs"] as? Double, 12_250)
    XCTAssertEqual(r["isPlaying"] as? Bool, true)
  }

  func testUnknownDurationAndPositionBecomeNil() {
    let r = NowPlayingReading.make(
      title: "a", artist: "b", album: nil, durationSeconds: 0, positionSeconds: .nan,
      isPlaying: false)
    XCTAssertNil(r["durationMs"] as? Double)
    XCTAssertNil(r["positionMs"] as? Double)
  }

  func testNeverNamesASourceAndNeverAnAdvertisement() {
    let r = NowPlayingReading.make(
      title: "a", artist: "b", album: nil, durationSeconds: 100, positionSeconds: 0,
      isPlaying: true)
    XCTAssertTrue(r["source"] is NSNull)
    XCTAssertEqual(r["isAdvertisement"] as? Bool, false)
    XCTAssertEqual(r["positionMs"] as? Double, 0)
  }

  func testKeysMatchTheTypeScriptReading() {
    let r = NowPlayingReading.make(
      title: nil, artist: nil, album: nil, durationSeconds: 0, positionSeconds: 0, isPlaying: false)
    XCTAssertEqual(
      Set(r.keys),
      ["title", "artist", "album", "durationMs", "positionMs", "isPlaying", "isAdvertisement", "source"])
  }

  func testAccessMapping() {
    XCTAssertEqual(NowPlayingReading.access(rawStatus: 0), "undetermined")
    XCTAssertEqual(NowPlayingReading.access(rawStatus: 1), "denied")
    XCTAssertEqual(NowPlayingReading.access(rawStatus: 2), "denied")
    XCTAssertEqual(NowPlayingReading.access(rawStatus: 3), "granted")
  }
}
