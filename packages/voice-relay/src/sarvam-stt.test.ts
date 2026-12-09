import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { toSarvamWav } from "./sarvam-stt.js";

describe("toSarvamWav", () => {
  it("passes clean audio/wav through without re-encoding", async () => {
    const fakeWav = Buffer.from("RIFF0000WAVE");
    const res = await toSarvamWav(fakeWav, "audio/wav; codecs=1");
    expect(res.mimeType).toBe("audio/wav");
    expect(res.filename).toBe("speech.wav");
    expect(res.buffer).toEqual(fakeWav);
  });

  it("transcodes browser audio/webm;codecs=opus into valid RIFF WAVE", async () => {
    // Generate a tiny 0.2s real WebM/Opus sample in memory with ffmpeg
    const webmBuf = execFileSync("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=48000:cl=mono",
      "-t",
      "0.2",
      "-c:a",
      "libopus",
      "-f",
      "webm",
      "pipe:1",
    ]);

    const res = await toSarvamWav(webmBuf, "audio/webm; codecs=opus");
    expect(res.mimeType).toBe("audio/wav");
    expect(res.filename).toBe("speech.wav");
    expect(res.buffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(res.buffer.subarray(8, 12).toString("ascii")).toBe("WAVE");
  });
});
