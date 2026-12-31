import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { Accelerometer, AccelerometerGesture, type Sample3D } from "./accelerometer";
import { GestureInjector, type GestureSampleTarget, IDLE_SAMPLE, tiltedSample } from "./gesture-injector";

const PERIOD_MS = 20;

/** Records every fed sample and reports a fixed period, for cadence assertions. */
class RecordingTarget implements GestureSampleTarget {
  readonly samples: Sample3D[] = [];
  period = PERIOD_MS;

  getPeriod(): number {
    return this.period;
  }

  feedSample(sample: Sample3D): void {
    this.samples.push(sample);
  }
}

/** Advances the injector by `periods` whole sample periods, one feed at a time. */
function feedPeriods(injector: GestureInjector, periods: number): void {
  for (let i = 0; i < periods; i++) {
    injector.advance(PERIOD_MS);
  }
}

/** Advances the injector by `periods` sample periods and returns each gesture recognized meanwhile, repeats left out. */
function gesturesOver(
  injector: GestureInjector,
  accelerometer: Accelerometer,
  periods: number
): AccelerometerGesture[] {
  const gestures: AccelerometerGesture[] = [];
  for (let i = 0; i < periods; i++) {
    injector.advance(PERIOD_MS);
    const gesture = accelerometer.getGesture();
    if (gesture !== gestures[gestures.length - 1]) {
      gestures.push(gesture);
    }
  }
  return gestures;
}

const POSTURES: readonly AccelerometerGesture[] = [
  AccelerometerGesture.TiltLeft,
  AccelerometerGesture.TiltRight,
  AccelerometerGesture.TiltUp,
  AccelerometerGesture.TiltDown,
  AccelerometerGesture.FaceUp,
  AccelerometerGesture.FaceDown,
];

describe("GestureInjector cadence", () => {
  it("feeds one sample per elapsed sample period, accumulating across calls", () => {
    const target = new RecordingTarget();
    const injector = new GestureInjector(target);

    injector.advance(50); // two whole periods, 10 ms carried
    assert.equal(target.samples.length, 2);

    injector.advance(10); // 10 + 10 reaches one more period
    assert.equal(target.samples.length, 3);

    injector.advance(5); // below the period: no feed
    assert.equal(target.samples.length, 3);
  });

  it("feeds the idle reading until a gesture is selected", () => {
    const target = new RecordingTarget();
    const injector = new GestureInjector(target);

    injector.advance(PERIOD_MS);
    assert.deepEqual(target.samples[0], IDLE_SAMPLE);
  });

  it("does not feed when the period is non-positive", () => {
    const target = new RecordingTarget();
    target.period = 0;
    const injector = new GestureInjector(target);

    injector.advance(1000);
    assert.equal(target.samples.length, 0);
  });
});

describe("GestureInjector posture gestures", () => {
  for (const gesture of POSTURES) {
    it(`recognizes and holds ${AccelerometerGesture[gesture]}`, () => {
      const accelerometer = new Accelerometer();
      const injector = new GestureInjector(accelerometer);

      injector.select(gesture);
      feedPeriods(injector, 30);
      assert.equal(accelerometer.getGesture(), gesture);

      // Sticky: the posture persists for as long as the selection stands.
      feedPeriods(injector, 90);
      assert.equal(accelerometer.getGesture(), gesture);
    });
  }

  it("returns to the idle reading when none is selected", () => {
    const accelerometer = new Accelerometer();
    const injector = new GestureInjector(accelerometer);

    injector.select(AccelerometerGesture.TiltRight);
    feedPeriods(injector, 30);
    assert.equal(accelerometer.getGesture(), AccelerometerGesture.TiltRight);

    injector.select(AccelerometerGesture.None);
    feedPeriods(injector, 30);
    assert.equal(accelerometer.getGesture(), AccelerometerGesture.None);
    assert.deepEqual(accelerometer.getSample(), IDLE_SAMPLE);
  });
});

describe("GestureInjector momentary gestures", () => {
  for (const gesture of [AccelerometerGesture.Shake, AccelerometerGesture.Freefall]) {
    it(`recognizes ${AccelerometerGesture[gesture]} once, then returns to idle`, () => {
      const accelerometer = new Accelerometer();
      const injector = new GestureInjector(accelerometer);

      // Establish the resting reading before the momentary gesture plays.
      feedPeriods(injector, 5);

      injector.select(gesture);
      const { None } = AccelerometerGesture;
      assert.deepEqual(gesturesOver(injector, accelerometer, 60), [None, gesture, None]);
      assert.deepEqual(accelerometer.getSample(), IDLE_SAMPLE);
    });
  }
});

describe("GestureInjector current selection", () => {
  it("reports None before any selection", () => {
    const injector = new GestureInjector(new Accelerometer());
    assert.equal(injector.currentGesture(), AccelerometerGesture.None);
  });

  for (const gesture of [AccelerometerGesture.TiltLeft, AccelerometerGesture.FaceUp]) {
    it(`holds ${AccelerometerGesture[gesture]} across advances`, () => {
      const injector = new GestureInjector(new Accelerometer());

      injector.select(gesture);
      assert.equal(injector.currentGesture(), gesture);

      // The held posture survives feeding: the selection is what the picker reads back.
      feedPeriods(injector, 90);
      assert.equal(injector.currentGesture(), gesture);
    });
  }

  it("reports None when none is selected", () => {
    const injector = new GestureInjector(new Accelerometer());

    injector.select(AccelerometerGesture.TiltRight);
    assert.equal(injector.currentGesture(), AccelerometerGesture.TiltRight);

    injector.select(AccelerometerGesture.None);
    assert.equal(injector.currentGesture(), AccelerometerGesture.None);
  });

  for (const gesture of [AccelerometerGesture.Shake, AccelerometerGesture.Freefall]) {
    it(`reports ${AccelerometerGesture[gesture]} while it plays, then None`, () => {
      const injector = new GestureInjector(new Accelerometer());

      injector.select(gesture);
      assert.equal(injector.currentGesture(), gesture);
      feedPeriods(injector, 1);
      assert.equal(injector.currentGesture(), gesture);

      feedPeriods(injector, 60);
      assert.equal(injector.currentGesture(), AccelerometerGesture.None);
    });
  }
});

describe("a board at rest", () => {
  it("reads level, and is no gesture", () => {
    const accelerometer = new Accelerometer();
    const injector = new GestureInjector(accelerometer);
    assert.deepEqual(gesturesOver(injector, accelerometer, 100), [AccelerometerGesture.None]);

    assert.deepEqual([accelerometer.getX(), accelerometer.getY()], [0, 0]);
    assert.deepEqual([accelerometer.getPitch(), accelerometer.getRoll()], [0, 0]);
  });
});

describe("the reading of a tilt", () => {
  const { None, TiltRight, TiltLeft, TiltUp, TiltDown } = AccelerometerGesture;
  const sides = [
    { side: TiltRight, right: 1, up: 0 },
    { side: TiltLeft, right: -1, up: 0 },
    { side: TiltUp, right: 0, up: 1 },
    { side: TiltDown, right: 0, up: -1 },
    { side: TiltRight, right: Math.cos(0.3), up: Math.sin(0.3) },
    { side: TiltDown, right: Math.sin(0.3), up: -Math.cos(0.3) },
  ];

  function recognized(rightDegrees: number, upDegrees: number): AccelerometerGesture {
    const accelerometer = new Accelerometer();
    const injector = new GestureInjector(accelerometer);
    injector.hold(tiltedSample(rightDegrees, upDegrees));
    feedPeriods(injector, 30);
    return accelerometer.getGesture();
  }

  for (const { side, right, up } of sides) {
    it(`is ${AccelerometerGesture[side]} at 60 degrees toward ${right.toFixed(1)}, ${up.toFixed(1)}, and nothing up to 50`, () => {
      for (let degrees = 0; degrees <= 50; degrees += 5) {
        assert.equal(recognized(right * degrees, up * degrees), None, `${degrees} degrees`);
      }
      assert.equal(recognized(right * 60, up * 60), side);
    });
  }

  it("is a tilt from 54 degrees on", () => {
    assert.equal(recognized(53, 0), None);
    assert.equal(recognized(54, 0), TiltRight);
  });

  it("is level at no tilt", () => {
    assert.deepEqual(tiltedSample(0, 0), IDLE_SAMPLE);
  });

  it("never reads more than 1 g, reads 1 g wherever z is not held back, and never reads as a face", () => {
    for (let right = -62; right <= 62; right += 2) {
      for (let up = -62; up <= 62; up += 2) {
        const { x, y, z } = tiltedSample(right, up);
        const size = Math.hypot(x, y, z);
        assert.ok(size <= 1001, `${right}, ${up} reads ${size}`);
        assert.ok(Math.abs(z) === 790 || size >= 999, `${right}, ${up} reads ${size}`);
        assert.ok(Math.abs(z) <= 790);
      }
    }
  });
});

describe("a reading held from outside", () => {
  const { None, Shake, Freefall, TiltLeft, TiltRight, FaceUp } = AccelerometerGesture;
  const tiltedRight = tiltedSample(60, 0);
  let accelerometer: Accelerometer;
  let injector: GestureInjector;

  beforeEach(() => {
    accelerometer = new Accelerometer();
    injector = new GestureInjector(accelerometer);
    feedPeriods(injector, 10);
  });

  it("is fed at the sample period until it is let go, and then the board is at rest", () => {
    const target = new RecordingTarget();
    const held = new GestureInjector(target);
    held.hold(tiltedRight);
    held.advance(50);
    assert.deepEqual(target.samples, [tiltedRight, tiltedRight]);

    held.letGo();
    feedPeriods(held, 30);
    assert.deepEqual(target.samples[target.samples.length - 1], IDLE_SAMPLE);
  });

  it("follows each new reading", () => {
    injector.hold(tiltedRight);
    feedPeriods(injector, 10);
    injector.hold(tiltedSample(-60, 0));
    feedPeriods(injector, 10);
    assert.equal(accelerometer.getGesture(), TiltLeft);
  });

  for (const gesture of [Shake, Freefall]) {
    it(`comes back after a ${AccelerometerGesture[gesture]} played over it`, () => {
      injector.hold(tiltedRight);
      assert.deepEqual(gesturesOver(injector, accelerometer, 30), [None, TiltRight]);

      injector.select(gesture);
      const seen = gesturesOver(injector, accelerometer, 60);
      assert.equal(seen.filter((each) => each === gesture).length, 1);
      assert.equal(seen[seen.length - 1], TiltRight);
      assert.deepEqual(accelerometer.getSample(), tiltedRight);
    });
  }

  it("let go or changed while a shake plays, leaves the shake whole", () => {
    injector.hold(tiltedRight);
    injector.select(Shake);
    feedPeriods(injector, 1);
    injector.hold(tiltedSample(-60, 0));
    injector.letGo();

    assert.deepEqual(gesturesOver(injector, accelerometer, 60), [None, Shake, None]);
    assert.deepEqual(accelerometer.getSample(), IDLE_SAMPLE);
  });

  it("takes the place of a posture, and a posture that of it", () => {
    injector.select(FaceUp);
    injector.hold(tiltedRight);
    assert.equal(injector.currentGesture(), None);
    injector.letGo();
    feedPeriods(injector, 30);
    assert.deepEqual(accelerometer.getSample(), IDLE_SAMPLE);

    injector.hold(tiltedRight);
    injector.select(FaceUp);
    feedPeriods(injector, 30);
    assert.equal(accelerometer.getGesture(), FaceUp);
  });

  it("letting go of none leaves a posture as it is", () => {
    injector.select(FaceUp);
    injector.letGo();
    feedPeriods(injector, 30);
    assert.equal(accelerometer.getGesture(), FaceUp);
  });
});

describe("a shake as a brain sees it, which looks once each frame", () => {
  const { None, Shake, TiltRight, TiltUp } = AccelerometerGesture;

  /** The tilts, in degrees, that a board is held at in turn up to the shake, and what is seen from then on. */
  const settings = {
    "from rest": { held: [], seen: [None, Shake, None] },
    "over a tilt to the right": { held: [[60, 0]], seen: [TiltRight, Shake, None, TiltRight] },
    "over a tilt up": { held: [[0, 60]], seen: [TiltUp, Shake, None, TiltUp] },
    // Its zero crossings, too few for a shake of their own, still count as the shake begins.
    "right after a drag to and fro": {
      held: [
        [40, 0],
        [-40, 0],
        [40, 0],
        [0, 0],
      ],
      seen: [None, Shake, None],
    },
  } as const;

  /** The gesture after each frame from the one before the shake on, for a sample period that began `phaseMs` earlier. */
  function seenByFrame(held: readonly (readonly [number, number])[], frameMs: number, phaseMs: number) {
    const accelerometer = new Accelerometer();
    const injector = new GestureInjector(accelerometer);
    feedPeriods(injector, 20);
    for (const [right, up] of held) {
      injector.hold(tiltedSample(right, up));
      feedPeriods(injector, held.length === 1 ? 20 : 4);
    }
    injector.advance(phaseMs);
    const gestures = [accelerometer.getGesture()];
    injector.select(Shake);
    for (let ms = 0; ms < 1000; ms += frameMs) {
      injector.advance(frameMs);
      gestures.push(accelerometer.getGesture());
    }
    return gestures;
  }

  for (const [name, { held, seen }] of Object.entries(settings)) {
    for (const frameMs of [16, 25, 33, 40, 50]) {
      it(`${name}, is one at every phase of ${frameMs} ms frames, with no other gesture beside it`, () => {
        for (let phaseMs = 0; phaseMs < PERIOD_MS; phaseMs++) {
          const gestures = seenByFrame(held, frameMs, phaseMs);
          const changes = gestures.filter((gesture, i) => gesture !== gestures[i - 1]);
          assert.deepEqual(changes, seen, `phase ${phaseMs} ms`);
        }
      });
    }
  }

  it("from rest, is reported for three samples, also when it is played again", () => {
    const accelerometer = new Accelerometer();
    const injector = new GestureInjector(accelerometer);
    feedPeriods(injector, 20);
    for (let play = 0; play < 3; play++) {
      injector.select(Shake);
      let samples = 0;
      for (let i = 0; i < 60; i++) {
        feedPeriods(injector, 1);
        samples += accelerometer.getGesture() === Shake ? 1 : 0;
      }
      assert.equal(samples, 3);
    }
  });
});
