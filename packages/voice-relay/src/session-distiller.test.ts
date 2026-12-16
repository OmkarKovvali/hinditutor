import { describe, expect, it } from "vitest";
import { extractAnthropicText } from "./session-distiller.js";

describe("extractAnthropicText", () => {
  it("finds the text block even when Claude 5.5 prepends a thinking block at index 0", () => {
    const content = [
      { type: "thinking", thinking: "internal reasoning..." },
      { type: "text", text: '{"summary":"Practiced SF and Georgia Tech"}' },
    ];
    expect(extractAnthropicText(content)).toBe(
      '{"summary":"Practiced SF and Georgia Tech"}'
    );
  });

  it("returns null when no text block is present", () => {
    expect(extractAnthropicText([{ type: "thinking" }])).toBeNull();
    expect(extractAnthropicText(undefined)).toBeNull();
  });
});
