import { AccelerometerGesture, type Sample3D } from "./accelerometer";
import { GESTURE_DAMPING, ONE_G, SHAKE_COUNT_THRESHOLD, SHAKE_TOLERANCE } from "./gesture-detector";

/**
 * The accelerometer behaviour {@link GestureInjector} drives: it feeds simulated
 * motion samples at the device sample period.
 */
export interface GestureSampleTarget {
  /** Returns the device sample period in milliseconds. */
  getPeriod(): number;

  /** Plays one simulated acceleration sample through the gesture detector. */
  feedSample(sample: Sample3D): void;
}

/**
 * Size, in milli-g, that the z axis of a board at rest or tilted by an angle
 * never exceeds: just under what the detector takes for a face posture.
 */
const Z_LIMIT = 790;

/**
 * Resting acceleration reading, in milli-g, fed when nothing else is: that of a
 * level board, face up, with z held at 790. The detector reports
 * {@link AccelerometerGesture.None} for it.
 */
export const IDLE_SAMPLE: Sample3D = { x: 0, y: 0, z: -Z_LIMIT };

/**
 * The reading of a face-up board turned out of level, in milli-g. The two angles
 * are the parts of one turn: its size is the length of the two together, and
 * their ratio is its direction. x and y are true to the angle, and so is z up to
 * 790 in size. Two zeros give {@link IDLE_SAMPLE}.
 *
 * @param rightDegrees - How far the right edge goes down; negative for the left edge.
 * @param upDegrees - How far the edge with the logo comes up; negative for down.
 */
export function tiltedSample(rightDegrees: number, upDegrees: number): Sample3D {
  const degrees = Math.hypot(rightDegrees, upDegrees);
  if (degrees === 0) {
    return IDLE_SAMPLE;
  }
  const radians = (degrees * Math.PI) / 180;
  const level = ONE_G * Math.sin(radians);
  const z = -ONE_G * Math.cos(radians);
  return {
    x: Math.round((level * rightDegrees) / degrees),
    y: Math.round((level * upDegrees) / degrees),
    z: Math.round(Math.max(-Z_LIMIT, Math.min(Z_LIMIT, z))),
  };
}

/** Number of samples a sticky posture ramps over before it holds at the target reading. */
const RAMP_SAMPLES = 8;

/** Per-axis amplitude, in milli-g, of the shake oscillation; above the shake tolerance and below the tilt threshold. */
const SHAKE_AMPLITUDE = SHAKE_TOLERANCE + 200;

/** Number of ~0 g samples held in the freefall sequence. */
const FREEFALL_SAMPLE_COUNT = GESTURE_DAMPING * 2;

/** The target reading, in milli-g, a sticky posture gesture holds. Returns undefined for non-posture gestures. */
function postureSample(gesture: AccelerometerGesture): Sample3D | undefined {
  switch (gesture) {
    case AccelerometerGesture.TiltLeft:
      return { x: -ONE_G, y: 0, z: 0 };
    case AccelerometerGesture.TiltRight:
      return { x: ONE_G, y: 0, z: 0 };
    case AccelerometerGesture.TiltDown:
      return { x: 0, y: -ONE_G, z: 0 };
    case AccelerometerGesture.TiltUp:
      return { x: 0, y: ONE_G, z: 0 };
    case AccelerometerGesture.FaceUp:
      return { x: 0, y: 0, z: -ONE_G };
    case AccelerometerGesture.FaceDown:
      return { x: 0, y: 0, z: ONE_G };
    default:
      return undefined;
  }
}

/**
 * Builds the shake sequence, all along x: swings that cross the shake tolerance
 * often enough to trip the zero-crossing detector, then a reading held still.
 *
 * The detector drops a recognized shake once its posture has been the same for
 * more than {@link GESTURE_DAMPING} samples. The one 0 g sample is a posture of
 * its own, too short to be reported, that starts this count anew: from rest, the
 * shake is reported for three samples, so that a brain that thinks 20 times a
 * second or more often sees it. Zero crossings left from a movement before trip
 * the detector on an earlier swing, and the shake is then reported a little longer.
 */
function shakeSequence(): Sample3D[] {
  const swings = Array.from({ length: SHAKE_COUNT_THRESHOLD }, (_unused, index) =>
    index % 2 === 0 ? SHAKE_AMPLITUDE : -SHAKE_AMPLITUDE
  );
  const still = [-SHAKE_AMPLITUDE, -SHAKE_AMPLITUDE, -SHAKE_AMPLITUDE];
  return [-SHAKE_AMPLITUDE, 0, ...swings, ...still].map((x) => ({ x, y: 0, z: 0 }));
}

/** Builds the freefall sequence: a ~0 g sample held under the freefall threshold for its detection window. */
function freefallSequence(): Sample3D[] {
  return Array.from({ length: FREEFALL_SAMPLE_COUNT }, () => ({ x: 0, y: 0, z: 0 }));
}

function lerpSample(from: Sample3D, to: Sample3D, fraction: number): Sample3D {
  return {
    x: Math.round(from.x + (to.x - from.x) * fraction),
    y: Math.round(from.y + (to.y - from.y) * fraction),
    z: Math.round(from.z + (to.z - from.z) * fraction),
  };
}

/**
 * Plays a selected gesture into an {@link Accelerometer} by feeding it a timed
 * x/y/z sample sequence at the device sample period, driving the real gesture
 * detector to recognize it. One instance per simulated device's accelerometer.
 *
 * Posture gestures (the four tilts and two faces) are sticky: the feed ramps to
 * the posture's reading and holds it until the selection changes. Shake and
 * freefall are momentary: their sequence plays once, then the feed returns to
 * the idle reading. Selecting {@link AccelerometerGesture.None} returns to the
 * idle reading.
 *
 * A reading from outside can take the place of a posture with {@link
 * GestureInjector.hold}, until {@link GestureInjector.letGo} or the selection of
 * a posture or none. A momentary gesture played meanwhile returns to it.
 *
 * Feeding is decoupled from any brain tick: {@link GestureInjector.advance}
 * accumulates elapsed time and feeds zero-or-more samples as it crosses the
 * period, so recognized gesture durations match the device. The sample sequence
 * content reads no clock; only the feed scheduling uses elapsed time.
 */
export class GestureInjector {
  private readonly target: GestureSampleTarget;
  private accumulatorMs = 0;
  private mode: "hold" | "momentary" = "hold";

  /** Last sample fed; the start point a new ramp interpolates from. */
  private lastSample: Sample3D = IDLE_SAMPLE;

  /** Hold-mode ramp endpoints and progress. */
  private rampStart: Sample3D = IDLE_SAMPLE;
  private holdTarget: Sample3D = IDLE_SAMPLE;
  private holdStep = 0;

  /** Momentary-mode sequence and cursor. */
  private momentarySamples: readonly Sample3D[] = [];
  private momentaryStep = 0;

  /** The reading from outside that is held, or undefined. */
  private heldSample: Sample3D | undefined;

  /**
   * The currently selected gesture: the held posture while a posture stands, the
   * playing gesture while a momentary (shake or freefall) plays, and
   * {@link AccelerometerGesture.None} when idle, while a reading from outside is held, or after a
   * momentary completes.
   */
  private selectedGesture: AccelerometerGesture = AccelerometerGesture.None;

  /**
   * @param target - The accelerometer this injector feeds.
   */
  constructor(target: GestureSampleTarget) {
    this.target = target;
  }

  /**
   * Selects the gesture to play. Postures hold until the next selection; shake
   * and freefall play once and then return to a reading held from outside, or to
   * idle. {@link AccelerometerGesture.None} (or any unsupported gesture) returns
   * to the idle reading. All but shake and freefall end a reading held from
   * outside.
   *
   * @param gesture - The gesture to inject.
   */
  select(gesture: AccelerometerGesture): void {
    if (gesture === AccelerometerGesture.Shake) {
      this.startMomentary(gesture, shakeSequence());
      return;
    }
    if (gesture === AccelerometerGesture.Freefall) {
      this.startMomentary(gesture, freefallSequence());
      return;
    }
    const posture = postureSample(gesture);
    this.heldSample = undefined;
    this.selectedGesture = posture ? gesture : AccelerometerGesture.None;
    this.enterHold(posture ?? IDLE_SAMPLE);
  }

  /**
   * Holds a reading given from outside, such as that of a board in a hand, in
   * place of a selected posture or of the reading held before. A shake or a
   * freefall that plays is played to its end first.
   *
   * @param sample - The reading to feed from now on, in milli-g.
   */
  hold(sample: Sample3D): void {
    this.heldSample = sample;
    if (this.mode === "hold") {
      this.selectedGesture = AccelerometerGesture.None;
    }
  }

  /** Lets go of the reading {@link hold} gave, which returns to the idle reading. Does nothing when none is held. */
  letGo(): void {
    if (!this.heldSample) {
      return;
    }
    this.heldSample = undefined;
    if (this.mode === "hold") {
      this.enterHold(IDLE_SAMPLE);
    }
  }

  /**
   * Returns the currently selected gesture: the held posture for a posture, the
   * playing gesture while a momentary (shake or freefall) plays, and
   * {@link AccelerometerGesture.None} for None/idle, while a reading from outside is held, or after
   * a momentary completes.
   */
  currentGesture(): AccelerometerGesture {
    return this.selectedGesture;
  }

  /**
   * Advances the feed by elapsed time, feeding one sample per elapsed sample
   * period. Feeds zero-or-more samples as the accumulated time crosses the
   * period.
   *
   * @param elapsedMs - Elapsed simulated time in milliseconds.
   */
  advance(elapsedMs: number): void {
    const period = this.target.getPeriod();
    if (period <= 0) {
      return;
    }
    this.accumulatorMs += elapsedMs;
    while (this.accumulatorMs >= period) {
      this.accumulatorMs -= period;
      this.feedStep();
    }
  }

  private startMomentary(gesture: AccelerometerGesture, samples: readonly Sample3D[]): void {
    this.mode = "momentary";
    this.selectedGesture = gesture;
    this.momentarySamples = samples;
    this.momentaryStep = 0;
  }

  private enterHold(targetSample: Sample3D): void {
    this.mode = "hold";
    this.rampStart = this.lastSample;
    this.holdTarget = targetSample;
    this.holdStep = 0;
  }

  private feedStep(): void {
    if (this.mode === "momentary") {
      this.feedMomentaryStep();
    } else {
      this.feedHoldStep();
    }
  }

  private feedHoldStep(): void {
    if (this.heldSample) {
      this.feed(this.heldSample);
      return;
    }
    let sample: Sample3D;
    if (this.holdStep < RAMP_SAMPLES) {
      sample = lerpSample(this.rampStart, this.holdTarget, (this.holdStep + 1) / RAMP_SAMPLES);
    } else {
      sample = this.holdTarget;
    }
    if (this.holdStep < RAMP_SAMPLES) {
      this.holdStep++;
    }
    this.feed(sample);
  }

  private feedMomentaryStep(): void {
    if (this.momentaryStep >= this.momentarySamples.length) {
      this.selectedGesture = AccelerometerGesture.None;
      this.enterHold(IDLE_SAMPLE);
      this.feedHoldStep();
      return;
    }
    this.feed(this.momentarySamples[this.momentaryStep]!);
    this.momentaryStep++;
  }

  private feed(sample: Sample3D): void {
    this.lastSample = sample;
    this.target.feedSample(sample);
  }
}
