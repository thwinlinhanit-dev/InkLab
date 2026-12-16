import { describe, expect, it } from "vitest";
import {
  computeLens,
  createInitialOpticsState,
  evaluateOpticsCondition,
} from "../../src/labs/ray-optics/optics-logic.ts";

describe("Ray Optics Bench logic", () => {
  it("computes thin-lens image test vectors for convex lenses", () => {
    const base = createInitialOpticsState({
      lensType: "convex",
      focalLengthCm: 10,
      objectHeightCm: 4,
      screenDistanceCm: 20,
    });

    const at20 = computeLens({ ...base, objectDistanceCm: 20 });
    expect(at20.imageDistanceCm).toBeCloseTo(20, 10);
    expect(at20.magnification).toBeCloseTo(-1, 10);
    expect(at20.imageHeightCm).toBeCloseTo(-4, 10);
    expect(at20.imageReal).toBe(true);
    expect(at20.imageInverted).toBe(true);
    expect(at20.imageMagnified).toBe(false);
    expect(at20.screenFocused).toBe(true);

    const inside = computeLens({ ...base, objectDistanceCm: 5, screenDistanceCm: -10 });
    expect(inside.imageDistanceCm).toBeCloseTo(-10, 10);
    expect(inside.magnification).toBeCloseTo(2, 10);
    expect(inside.imageReal).toBe(false);
    expect(inside.imageInverted).toBe(false);
    expect(inside.imageMagnified).toBe(true);
    expect(inside.screenFocused).toBe(false);

    const at30 = computeLens({ ...base, objectDistanceCm: 30, screenDistanceCm: 15 });
    expect(at30.imageDistanceCm).toBeCloseTo(15, 10);
    expect(at30.magnification).toBeCloseTo(-0.5, 10);
    expect(at30.imageReal).toBe(true);
    expect(at30.imageInverted).toBe(true);
    expect(at30.imageMagnified).toBe(false);
    expect(at30.screenFocused).toBe(true);
  });

  it("computes diverging concave lens images and normalizes signed focal lengths", () => {
    const concave = createInitialOpticsState({
      lensType: "concave",
      focalLengthCm: 10,
      objectDistanceCm: 20,
      objectHeightCm: 4,
    });
    expect(concave.focalLengthCm).toBe(-10);
    const result = computeLens(concave);
    expect(result.imageDistanceCm).toBeCloseTo(-6.6666667, 5);
    expect(result.magnification).toBeCloseTo(0.3333333, 5);
    expect(result.imageReal).toBe(false);
    expect(result.imageInverted).toBe(false);
    expect(result.imageMagnified).toBe(false);
    expect(result.screenFocused).toBe(false);

    const inferred = createInitialOpticsState({ focalLengthCm: -10 });
    expect(inferred.lensType).toBe("concave");
    expect(inferred.focalLengthCm).toBe(-10);
  });

  it("marks the focal-point object as image at infinity and disables image verbs", () => {
    const atFocus = createInitialOpticsState({
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 10,
      screenDistanceCm: 10,
      raysVisible: true,
    });
    const result = computeLens(atFocus);
    expect(result.imageAtInfinity).toBe(true);
    expect(result.imageDistanceCm).toBeNull();
    expect(result.magnification).toBeNull();
    expect(result.imageReal).toBe(false);
    expect(result.imageInverted).toBe(false);
    expect(result.imageMagnified).toBe(false);
    expect(result.screenFocused).toBe(false);

    expect(evaluateOpticsCondition(atFocus, "lens_type_is:convex&&focal_length_near:10,0.1")).toBe(true);
    expect(evaluateOpticsCondition(atFocus, "object_distance_near:10,0.1")).toBe(true);
    expect(evaluateOpticsCondition(atFocus, "image_distance_near:0,100")).toBe(false);
    expect(evaluateOpticsCondition(atFocus, "magnification_near:0,100")).toBe(false);
    expect(evaluateOpticsCondition(atFocus, "image_real_is:false")).toBe(false);
    expect(evaluateOpticsCondition(atFocus, "image_inverted_is:false")).toBe(false);
    expect(evaluateOpticsCondition(atFocus, "image_magnified_is:false")).toBe(false);
    expect(evaluateOpticsCondition(atFocus, "screen_focused")).toBe(false);
    expect(evaluateOpticsCondition(atFocus, "rays_visible_is:true")).toBe(true);
  });

  it("evaluates screen focus tolerance and ray visibility", () => {
    const state = createInitialOpticsState({
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      screenDistanceCm: 15.4,
      raysVisible: false,
    });
    expect(computeLens(state).imageDistanceCm).toBeCloseTo(15, 10);
    expect(evaluateOpticsCondition(state, "screen_focused")).toBe(true);
    expect(evaluateOpticsCondition({ ...state, screenDistanceCm: 15.6 }, "screen_focused")).toBe(false);
    expect(evaluateOpticsCondition(state, "rays_visible_is:false")).toBe(true);
    expect(evaluateOpticsCondition(state, "rays_visible_is:true")).toBe(false);
    // Virtual images can never be focused on a screen.
    expect(
      evaluateOpticsCondition(
        { ...state, objectDistanceCm: 5, screenDistanceCm: -10 },
        "screen_focused",
      ),
    ).toBe(false);
  });

  it("clamps config and restore-snapshot bounds and keeps signed focal length consistent", () => {
    const clamped = createInitialOpticsState({
      lensType: "concave",
      focalLengthCm: 999,
      objectDistanceCm: -4,
      objectHeightCm: 80,
      screenDistanceCm: 500,
    });
    expect(clamped.lensType).toBe("concave");
    expect(clamped.focalLengthCm).toBe(-30);
    expect(clamped.objectDistanceCm).toBe(2);
    expect(clamped.objectHeightCm).toBe(10);
    expect(clamped.screenDistanceCm).toBe(80);

    const reconciled = createInitialOpticsState({ lensType: "convex", focalLengthCm: -12 });
    expect(reconciled.lensType).toBe("convex");
    expect(reconciled.focalLengthCm).toBe(12);

    const finiteFallback = createInitialOpticsState({
      lensType: "convex",
      focalLengthCm: Number.NaN,
      objectDistanceCm: Number.POSITIVE_INFINITY,
      objectHeightCm: "4",
      screenDistanceCm: -50,
    });
    expect(finiteFallback).toMatchObject({
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      objectHeightCm: 4,
      screenDistanceCm: 0,
    });

    const restored = createInitialOpticsState({
      ...clamped,
      objectDistanceCm: 20,
      screenDistanceCm: 20,
      lensType: "convex",
      focalLengthCm: 10,
      objectHeightCm: 4,
    });
    expect(restored).toEqual({
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 20,
      objectHeightCm: 4,
      screenDistanceCm: 20,
      raysVisible: true,
    });
    expect(computeLens(restored).imageDistanceCm).toBeCloseTo(20, 10);
  });

  it("evaluates lens, image and magnification condition atoms", () => {
    const realImage = createInitialOpticsState({
      lensType: "convex",
      focalLengthCm: 10,
      objectDistanceCm: 30,
      screenDistanceCm: 15,
    });
    expect(
      evaluateOpticsCondition(
        realImage,
        "lens_type_is:convex&&image_distance_near:15,0.5&&magnification_near:-0.5,0.01",
      ),
    ).toBe(true);
    expect(evaluateOpticsCondition(realImage, "image_real_is:true&&image_inverted_is:true")).toBe(true);
    expect(evaluateOpticsCondition(realImage, "image_magnified_is:true")).toBe(false);
    expect(evaluateOpticsCondition(realImage, "screen_focused&&rays_visible_is:true")).toBe(true);
    expect(evaluateOpticsCondition(realImage, "lens_type_is:convex||screen_focused")).toBe(true);
    expect(evaluateOpticsCondition(realImage, "not_a_verb:1")).toBe(false);
  });
});
