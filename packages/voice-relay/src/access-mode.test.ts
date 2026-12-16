import { describe, expect, it } from "vitest";
import { resolveSessionMode } from "./access-mode.js";

describe("resolveSessionMode (Owner vs Guest isolation)", () => {
  it("treats localhost requests with no Tailscale header as owner unless ?guest=1 is set", () => {
    expect(resolveSessionMode({ url: "/ws", headers: {} }, "okovvali5@gmail.com")).toEqual({
      isGuest: false,
      userLogin: undefined,
    });

    expect(resolveSessionMode({ url: "/ws?guest=1", headers: {} }, "okovvali5@gmail.com")).toEqual({
      isGuest: true,
      userLogin: undefined,
    });
  });

  it("identifies matching Tailscale-User-Login as owner and any other shared user as guest", () => {
    expect(
      resolveSessionMode(
        {
          url: "/ws",
          headers: { "tailscale-user-login": "okovvali5@gmail.com" },
        },
        "okovvali5@gmail.com"
      )
    ).toEqual({
      isGuest: false,
      userLogin: "okovvali5@gmail.com",
    });

    expect(
      resolveSessionMode(
        {
          url: "/ws",
          headers: { "tailscale-user-login": "friend@gmail.com" },
        },
        "okovvali5@gmail.com"
      )
    ).toEqual({
      isGuest: true,
      userLogin: "friend@gmail.com",
    });
  });

  it("forces guest mode even for the owner when ?guest=1 is in the URL", () => {
    expect(
      resolveSessionMode(
        {
          url: "/ws?guest=1",
          headers: { "tailscale-user-login": "okovvali5@gmail.com" },
        },
        "okovvali5@gmail.com"
      )
    ).toEqual({
      isGuest: true,
      userLogin: "okovvali5@gmail.com",
    });
  });
});
