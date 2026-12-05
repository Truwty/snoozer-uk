import { describe, expect, it } from "vitest";
import { tiltEffectAngles } from "@/lib/profile-effects";

describe("profile tilt interaction", () => {
  it("keeps the tilt subtle enough to preserve card readability", () => {
    expect(tiltEffectAngles(0, 0, 100)).toEqual({ rotateX: 8, rotateY: -10 });
    expect(tiltEffectAngles(1, 1, 100)).toEqual({ rotateX: -8, rotateY: 10 });
    expect(tiltEffectAngles(0.5, 0.5, 100)).toEqual({ rotateX: 0, rotateY: 0 });
  });

  it("clamps out-of-range pointer coordinates and intensity", () => {
    expect(tiltEffectAngles(-5, 5, 150)).toEqual({ rotateX: -8, rotateY: -10 });
    expect(tiltEffectAngles(0, 0, -1)).toEqual({ rotateX: 0, rotateY: 0 });
  });
});
