#pragma once

#include <array>
#include <cstdint>
#include <cstring>
#include <limits>
#include <map>
#include <vector>

#include "core/codec/program-reader.h"
#include "core/platform/span.h"
#include "core/runtime/core-host-actions.h"
#include "core/runtime/core-type-atom-id.h"
#include "core/runtime/error-code.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/handle-table.h"
#include "core/runtime/host-action.h"
#include "core/runtime/host-function.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/random-stream.h"
#include "core/runtime/result.h"
#include "core/runtime/type-registry.h"
#include "core/runtime/value.h"
#include "core/runtime/vm.h"
#include "core/runtime/when-result.h"

namespace wendoo::test {

/**
 * Numeric device-profile id the shared conformance corpus is minted under; the
 * value every corpus binary's envelope and every committed trace header
 * carries. Mirrors `CONFORMANCE_PROFILE_ID` in
 * external/wendoo-lang/packages/conformance/src/profile.ts.
 */
inline constexpr uint32_t kConformanceProfileId = 1000;

/**
 * Number of type atoms the conformance profile declares, dense from
 * {@link TARGET_TYPE_ATOM_BASE}: `Point`, `Anchor`, `Target`, `Marker`, `Gauge`,
 * `Ring` and `Mount`. Mirrors `ConformanceTypeAtomIds` in
 * external/wendoo-lang/packages/conformance/src/profile.ts.
 */
inline constexpr uint32_t kConformanceTypeAtomCount = 7;

/**
 * Reader options every corpus binary decodes under: the profile's type atoms
 * and no shared ones, so a binary referencing any other atom fails to decode.
 */
inline constexpr ProgramReaderOptions kConformanceReaderOptions{kConformanceTypeAtomCount, 0};

/**
 * Stable host-action ids of the conformance host profile, allocated from the
 * target partition core reserves. Mirrors `ConformanceHostActions` in
 * external/wendoo-lang/packages/conformance/src/profile.ts; the ids are
 * wire-stable, so never renumber or reuse one.
 */
namespace ConformanceHostActions {
/** Synchronous sensor returning its argument unchanged. */
inline constexpr HostActionIds Echo{TARGET_ACTION_ID_BASE, TARGET_FUNC_ID_BASE};
/** Synchronous actuator returning void; the corpus's observable output channel. */
inline constexpr HostActionIds Emit{TARGET_ACTION_ID_BASE + 1, TARGET_FUNC_ID_BASE + 1};
/** Asynchronous actuator whose handle resolves to its value argument after a stated tick count. */
inline constexpr HostActionIds DeferEcho{TARGET_ACTION_ID_BASE + 2, TARGET_FUNC_ID_BASE + 2};
/** Asynchronous actuator whose handle rejects with `HostError` after a stated tick count. */
inline constexpr HostActionIds DeferFail{TARGET_ACTION_ID_BASE + 3, TARGET_FUNC_ID_BASE + 3};
/** Synchronous actuator that faults its calling fiber with `ScriptError`. */
inline constexpr HostActionIds Fault{TARGET_ACTION_ID_BASE + 4, TARGET_FUNC_ID_BASE + 4};
/** Presence-gated synchronous sensor delivering a value on the thinks its period divides. */
inline constexpr HostActionIds Signal{TARGET_ACTION_ID_BASE + 5, TARGET_FUNC_ID_BASE + 5};
/** Synchronous sensor returning its call site's read count since its page was activated. */
inline constexpr HostActionIds Counter{TARGET_ACTION_ID_BASE + 6, TARGET_FUNC_ID_BASE + 6};
/** Asynchronous actuator whose handle is cancelled after a stated tick count. */
inline constexpr HostActionIds DeferCancel{TARGET_ACTION_ID_BASE + 7, TARGET_FUNC_ID_BASE + 7};
/** Asynchronous sensor whose handle resolves to its value argument after a stated tick count. */
inline constexpr HostActionIds DeferRead{TARGET_ACTION_ID_BASE + 8, TARGET_FUNC_ID_BASE + 8};
/** Synchronous actuator over a String-typed argument slot, returning its argument. */
inline constexpr HostActionIds EmitText{TARGET_ACTION_ID_BASE + 9, TARGET_FUNC_ID_BASE + 10};
/** Synchronous actuator over a Boolean-typed argument slot, returning its argument. */
inline constexpr HostActionIds EmitFlag{TARGET_ACTION_ID_BASE + 10, TARGET_FUNC_ID_BASE + 11};
/** Asynchronous inline sensor whose handle resolves to a `Point` struct reading. */
inline constexpr HostActionIds DeferPoint{TARGET_ACTION_ID_BASE + 11, TARGET_FUNC_ID_BASE + 12};
/** Asynchronous inline sensor whose handle resolves to an `Anchor` native struct value. */
inline constexpr HostActionIds DeferAnchor{TARGET_ACTION_ID_BASE + 12, TARGET_FUNC_ID_BASE + 13};
/** Asynchronous inline sensor whose handle resolves to a resolver-backed `Target` value. */
inline constexpr HostActionIds DeferTarget{TARGET_ACTION_ID_BASE + 13, TARGET_FUNC_ID_BASE + 14};
/** Synchronous actuator returning void, receiving its repeated slot's arguments as one list. */
inline constexpr HostActionIds EmitAll{TARGET_ACTION_ID_BASE + 14, TARGET_FUNC_ID_BASE + 15};
/** Synchronous actuator returning void, destroying the world's one anchor host object. */
inline constexpr HostActionIds DestroyAnchor{TARGET_ACTION_ID_BASE + 15, TARGET_FUNC_ID_BASE + 16};
/** Synchronous inline sensor returning the number not-a-number. */
inline constexpr HostActionIds NotANumber{TARGET_ACTION_ID_BASE + 16, TARGET_FUNC_ID_BASE + 18};
/** Synchronous sensor returning `true` after writing a fresh `Point` to each of its two outputs. */
inline constexpr HostActionIds PointOutputs{TARGET_ACTION_ID_BASE + 17, TARGET_FUNC_ID_BASE + 19};
/** Synchronous inline sensor returning a `Marker` native struct value over the world's anchor. */
inline constexpr HostActionIds Marker{TARGET_ACTION_ID_BASE + 18, TARGET_FUNC_ID_BASE + 21};
/** Synchronous inline sensor returning the number 0. */
inline constexpr HostActionIds AnyZero{TARGET_ACTION_ID_BASE + 19, TARGET_FUNC_ID_BASE + 22};
/** Synchronous inline sensor returning the number not-a-number, declared to read any value. */
inline constexpr HostActionIds AnyNotANumber{TARGET_ACTION_ID_BASE + 20, TARGET_FUNC_ID_BASE + 23};
/** Synchronous inline sensor returning `false`. */
inline constexpr HostActionIds AnyFalse{TARGET_ACTION_ID_BASE + 21, TARGET_FUNC_ID_BASE + 24};
/** Synchronous inline sensor returning the empty text. */
inline constexpr HostActionIds AnyEmptyText{TARGET_ACTION_ID_BASE + 22, TARGET_FUNC_ID_BASE + 25};
/** Synchronous inline sensor returning a fresh empty list of numbers. */
inline constexpr HostActionIds EmptyList{TARGET_ACTION_ID_BASE + 23, TARGET_FUNC_ID_BASE + 26};
/** Synchronous actuator returning the WHEN result a read at its call gets. */
inline constexpr HostActionIds EmitWhen{TARGET_ACTION_ID_BASE + 24, TARGET_FUNC_ID_BASE + 27};
/** Asynchronous shaper whose handle resolves to the inverted signal two ticks after its dispatch.
 */
inline constexpr HostActionIds DeferInvert{TARGET_ACTION_ID_BASE + 25, TARGET_FUNC_ID_BASE + 28};
/** Asynchronous shaper whose handle resolves to twice the signal one tick after its dispatch. */
inline constexpr HostActionIds DeferDouble{TARGET_ACTION_ID_BASE + 26, TARGET_FUNC_ID_BASE + 29};
/** Synchronous sensor returning the WHEN result a read at its call gets. */
inline constexpr HostActionIds ReadWhen{TARGET_ACTION_ID_BASE + 27, TARGET_FUNC_ID_BASE + 30};
/** Synchronous sensor returning the clock its call site's page hooks last read, as a list. */
inline constexpr HostActionIds HookClock{TARGET_ACTION_ID_BASE + 28, TARGET_FUNC_ID_BASE + 31};
/** Asynchronous actuator whose body fails with `ScriptError` on every dispatch. */
inline constexpr HostActionIds AsyncFault{TARGET_ACTION_ID_BASE + 29, TARGET_FUNC_ID_BASE + 33};
/** Synchronous inline sensor returning a fresh `Ring` value that holds itself. */
inline constexpr HostActionIds Ring{TARGET_ACTION_ID_BASE + 30, TARGET_FUNC_ID_BASE + 35};
/** Synchronous inline sensor returning a `Mount` value, declared to read another struct type. */
inline constexpr HostActionIds MountedRig{TARGET_ACTION_ID_BASE + 31, TARGET_FUNC_ID_BASE + 36};
} // namespace ConformanceHostActions

/**
 * Stable funcIds of the conformance profile's operator overloads, continuing
 * the target partition offsets {@link ConformanceHostActions} allocates from.
 * Mirrors `ConformanceOperators` in
 * external/wendoo-lang/packages/conformance/src/profile.ts; the ids are
 * wire-stable, so never renumber or reuse one.
 */
namespace ConformanceOperators {
/**
 * Asynchronous infix `defer plus`, resolving to the sum of its two operands one
 * tick after its dispatch.
 */
inline constexpr uint32_t DeferAdd = TARGET_FUNC_ID_BASE + 9;
/**
 * Synchronous infix `point plus`, evaluating to the fieldwise sum of its two
 * `Point` operands.
 */
inline constexpr uint32_t PointAdd = TARGET_FUNC_ID_BASE + 17;
/** Asynchronous infix `defer fault`, whose body fails with `ScriptError` on every dispatch. */
inline constexpr uint32_t DeferFault = TARGET_FUNC_ID_BASE + 32;
} // namespace ConformanceOperators

/**
 * Stable funcIds of the conformance profile's host functions no tile or
 * operator carries, continuing the target partition offsets
 * {@link ConformanceHostActions}, {@link ConformanceOperators} and
 * {@link ConformanceOperatorOverloads} allocate from. Mirrors
 * `ConformanceHostFunctions` in
 * external/wendoo-lang/packages/conformance/src/profile.ts; the ids are
 * wire-stable, so never renumber or reuse one.
 */
namespace ConformanceHostFunctions {
/** Synchronous function returning its call site's call count. */
inline constexpr uint32_t Tally = TARGET_FUNC_ID_BASE + 34;
/** Asynchronous function that counts its call and finishes one tick after its dispatch. */
inline constexpr uint32_t Start = TARGET_FUNC_ID_BASE + 37;
/** Synchronous function returning the `start` calls finished since it last ran, as a list. */
inline constexpr uint32_t FinishedStarts = TARGET_FUNC_ID_BASE + 38;
} // namespace ConformanceHostFunctions

/**
 * Stable funcIds of the overloads the conformance profile adds to core
 * operators, continuing the target partition offsets
 * {@link ConformanceHostActions} and {@link ConformanceOperators} allocate
 * from. Mirrors `ConformanceOperatorOverloads` in
 * external/wendoo-lang/packages/conformance/src/profile.ts; the ids are
 * wire-stable, so never renumber or reuse one.
 */
namespace ConformanceOperatorOverloads {
/**
 * Synchronous `eq` over two `Point` operands, an overload of the core equality
 * operator: true exactly when both carry `Point` readings with equal fields.
 */
inline constexpr uint32_t PointEqual = TARGET_FUNC_ID_BASE + 20;
} // namespace ConformanceOperatorOverloads

/**
 * Stable type-atom id of the conformance `Point` struct type. Mirrors
 * `ConformanceTypeAtomIds.Point` in
 * external/wendoo-lang/packages/conformance/src/profile.ts; wire-stable, so
 * never renumber or reuse it.
 */
inline constexpr uint32_t kConformancePointAtomId = TARGET_TYPE_ATOM_BASE;

/** Field storage slot of the `Point` struct's `x` field. Mirrors `ConformancePointField.X`. */
inline constexpr uint32_t kConformancePointFieldX = 0;

/** Field storage slot of the `Point` struct's `y` field. Mirrors `ConformancePointField.Y`. */
inline constexpr uint32_t kConformancePointFieldY = 1;

/** Field storage slot count of the `Point` struct (its highest field id + 1). */
inline constexpr uint32_t kConformancePointSlotCount = 2;

/** `x` field value of every settled `defer point` reading. Mirrors `CONFORMANCE_POINT_READING.x`.
 */
inline constexpr mc_number_t kConformancePointX = 1.5;

/** `y` field value of every settled `defer point` reading. Mirrors `CONFORMANCE_POINT_READING.y`.
 */
inline constexpr mc_number_t kConformancePointY = 2.25;

/**
 * Stable type-atom id of the conformance `Anchor` native struct type. Mirrors
 * `ConformanceTypeAtomIds.Anchor` in
 * external/wendoo-lang/packages/conformance/src/profile.ts; wire-stable, so
 * never renumber or reuse it. Native struct values of the type carry it as
 * their `Value::typeId`, following the device-struct convention: atom ids sit
 * above every program type-table index, so the value classifies as native.
 */
inline constexpr uint32_t kConformanceAnchorAtomId = TARGET_TYPE_ATOM_BASE + 1;

/**
 * Stable type-atom id of the conformance `Target` native struct type. Mirrors
 * `ConformanceTypeAtomIds.Target`; wire-stable, so never renumber or reuse
 * it. Carried as the `Value::typeId` of the type's values, like
 * {@link kConformanceAnchorAtomId}.
 */
inline constexpr uint32_t kConformanceTargetAtomId = TARGET_TYPE_ATOM_BASE + 2;

/**
 * Stable type-atom id of the conformance `Marker` native struct type, the
 * profile's one type declaring an existence hook. Mirrors
 * `ConformanceTypeAtomIds.Marker`; wire-stable, so never renumber or reuse it.
 * Carried as the `Value::typeId` of the type's values, like
 * {@link kConformanceAnchorAtomId}.
 */
inline constexpr uint32_t kConformanceMarkerAtomId = TARGET_TYPE_ATOM_BASE + 3;

/**
 * Stable type-atom id of the conformance `Gauge` struct type, whose managed
 * values route `level` through a field getter and setter. Mirrors
 * `ConformanceTypeAtomIds.Gauge`; wire-stable, so never renumber or reuse it.
 */
inline constexpr uint32_t kConformanceGaugeAtomId = TARGET_TYPE_ATOM_BASE + 4;

/**
 * Stable type-atom id of the conformance `Ring` struct type, whose managed
 * values can hold themselves. Mirrors `ConformanceTypeAtomIds.Ring`;
 * wire-stable, so never renumber or reuse it.
 */
inline constexpr uint32_t kConformanceRingAtomId = TARGET_TYPE_ATOM_BASE + 5;

/**
 * Stable type-atom id of the conformance `Mount` native struct type, whose
 * setter counts and rejects every store. Mirrors `ConformanceTypeAtomIds.Mount`;
 * wire-stable, so never renumber or reuse it. Carried as the `Value::typeId` of
 * the type's values, like {@link kConformanceAnchorAtomId}.
 */
inline constexpr uint32_t kConformanceMountAtomId = TARGET_TYPE_ATOM_BASE + 6;

/** Field id of the `Mount` type's `anchor` field. Mirrors `ConformanceMountField.Anchor`. */
inline constexpr uint32_t kConformanceMountFieldAnchor = 0;

/** Field id of the `Mount` type's `stores` field. Mirrors `ConformanceMountField.Stores`. */
inline constexpr uint32_t kConformanceMountFieldStores = 1;

/** Field storage slot of the `Gauge` struct's `index` field. Mirrors `ConformanceGaugeField.Index`.
 */
inline constexpr uint32_t kConformanceGaugeFieldIndex = 0;

/** Field id of the `Gauge` struct's `level` field. Mirrors `ConformanceGaugeField.Level`. */
inline constexpr uint32_t kConformanceGaugeFieldLevel = 1;

/** Field storage slot count of the `Gauge` struct (its highest field id + 1). */
inline constexpr uint32_t kConformanceGaugeSlotCount = 2;

/**
 * Level every gauge holds until a write sets it. Mirrors
 * `CONFORMANCE_GAUGE_START_LEVEL`.
 */
inline constexpr mc_number_t kConformanceGaugeStartLevel = 0;

/** Field storage slot of the `Ring` struct's `x` field. Mirrors `ConformanceRingField.X`. */
inline constexpr uint32_t kConformanceRingFieldX = 0;

/** Field storage slot of the `Ring` struct's `next` field. Mirrors `ConformanceRingField.Next`. */
inline constexpr uint32_t kConformanceRingFieldNext = 1;

/** Field storage slot count of the `Ring` struct (its highest field id + 1). */
inline constexpr uint32_t kConformanceRingSlotCount = 2;

/** `x` of the value a `ring` reading is. Mirrors `CONFORMANCE_RING_READING.outer`. */
inline constexpr mc_number_t kConformanceRingOuterX = 1.5;

/** `x` of the value a `ring` reading's added fields hold. Mirrors `CONFORMANCE_RING_READING.held`.
 */
inline constexpr mc_number_t kConformanceRingHeldX = 2.25;

/**
 * Names of the two added fields of every `ring` reading, in their order.
 * Mirrors `ConformanceRingAddedName`.
 */
inline constexpr std::array<const char*, 2> kConformanceRingAddedNames{"held", "again"};

/** Field id of the `Anchor` type's `x` field. Mirrors `ConformanceAnchorField.X`. */
inline constexpr uint32_t kConformanceAnchorFieldX = 0;

/** Field id of the `Anchor` type's `y` field. Mirrors `ConformanceAnchorField.Y`. */
inline constexpr uint32_t kConformanceAnchorFieldY = 1;

/**
 * Field id of the `Anchor` type's `at` field, a `Point` snapshot of the
 * anchor's `x` and `y`. Mirrors `ConformanceAnchorField.At`.
 */
inline constexpr uint32_t kConformanceAnchorFieldAt = 2;

/** Field id of the `Target` type's `value` field. Mirrors `ConformanceTargetField.Value`. */
inline constexpr uint32_t kConformanceTargetFieldValue = 0;

/** Field id of the `Marker` type's `x` field. Mirrors `ConformanceMarkerField.X`. */
inline constexpr uint32_t kConformanceMarkerFieldX = 0;

/** Starting `x` of the world's anchor host object. Mirrors `CONFORMANCE_ANCHOR_READING.x`. */
inline constexpr mc_number_t kConformanceAnchorX = 1.5;

/** Starting `y` of the world's anchor host object. Mirrors `CONFORMANCE_ANCHOR_READING.y`. */
inline constexpr mc_number_t kConformanceAnchorY = 2.25;

/** `value` of the first target resolution's object. Mirrors `CONFORMANCE_TARGET_READING.first`. */
inline constexpr mc_number_t kConformanceTargetFirstValue = 1.5;

/** `value` of every later target resolution's object. Mirrors `CONFORMANCE_TARGET_READING.second`.
 */
inline constexpr mc_number_t kConformanceTargetLaterValue = 8.5;

/**
 * The numbers a replay's random stream yields, in order, starting over from
 * the first once the last has been drawn. The last, `1 - 2^-26`, rounds to 1 at
 * f32; every other draw is exactly representable. Mirrors `CONFORMANCE_RANDOM_DRAWS` in
 * external/wendoo-lang/packages/conformance/src/profile.ts.
 */
inline constexpr std::array<mc_number_t, 6> kConformanceRandomDraws{
    0.25f, 0.875f, 0.0f, 0.5f, 0.0625f, static_cast<mc_number_t>(1.0 - 1.0 / 67108864.0)};

/**
 * The random stream every random read of a replay draws from: the
 * {@link kConformanceRandomDraws} in order, cycling. A fresh instance starts at
 * the first draw. Mirrors `ConformanceRandomStream` in
 * external/wendoo-lang/packages/conformance/src/profile.ts.
 */
struct ConformanceRandomStream final : RandomStream {
  /** Returns the next declared draw and advances the stream, wrapping after the last. */
  mc_number_t next() override {
    const mc_number_t draw = kConformanceRandomDraws[nextIndex];
    nextIndex = (nextIndex + 1) % kConformanceRandomDraws.size();
    return draw;
  }

private:
  size_t nextIndex = 0;
};

/** Host token of the world's one anchor object, carried as an `Anchor` value's handle. */
inline constexpr uint32_t kConformanceAnchorToken = 0;

/** Host token of an unresolved `Target` value: the lazy-resolver analog its snapshot materializes.
 */
inline constexpr uint32_t kConformanceTargetResolverToken = 0;

/** Host token of the target object the first resolution returns. */
inline constexpr uint32_t kConformanceTargetFirstToken = 1;

/** Host token of the target object every later resolution returns. */
inline constexpr uint32_t kConformanceTargetLaterToken = 2;

struct ConformancePointEnv;

/**
 * Mutable host state behind the profile's struct types with hooks: the anchor
 * object's fields and liveness, which `Anchor` and `Marker` values share, the
 * target resolution counter, the gauge levels, the count of stores asked of a
 * `Mount`, and the construction env the hooks that touch managed values work through. The corpus
 * harness installs a fresh instance per replay through
 * {@link gConformanceNativeEnv}, so two runs of one program observe the same
 * state.
 */
struct ConformanceNativeEnv {
  /** `x` field of the world's one anchor host object. */
  mc_number_t anchorX = kConformanceAnchorX;
  /** `y` field of the world's one anchor host object. */
  mc_number_t anchorY = kConformanceAnchorY;
  /** True once `destroy anchor` has run; a destroyed anchor designates nothing, and every `Marker`
   * value reads as gone. */
  bool anchorDestroyed = false;
  /** How many target resolutions have run; the first returns the first object. */
  uint32_t targetResolutions = 0;
  /** Levels written to the world's gauges, by gauge index. */
  std::map<mc_number_t, mc_number_t> gaugeLevels;
  /** How many stores the field setter of the `Mount` type has been asked for. */
  uint32_t mountStores = 0;
  /** Heap, type registry, and roots the field hooks build and read managed values through. */
  const ConformancePointEnv* pointEnv = nullptr;
};

/**
 * The active replay's native-struct host state, read by the profile's native
 * field hooks. The corpus test installs a fresh instance before a replay and
 * clears it after. Null outside a replay; every hook reads nil, rejects the
 * write, or passes the handle through while it is null.
 */
inline ConformanceNativeEnv* gConformanceNativeEnv = nullptr;

/**
 * Rule-variable key of the `open` `Point` output of `point outputs`: the
 * output identity (`Point` type, name `open`) as the compiled output tile
 * reads it. Mirrors `mkOutputVarKey(CONFORMANCE_POINT_TYPE_ID,
 * ConformancePointOutputName.Open)` in
 * external/wendoo-lang/packages/conformance/src/profile.ts.
 */
inline constexpr char kConformancePointOpenOutputKey[] = "__out.struct:<Point>.open";

/**
 * Rule-variable key of the `sealed` `Point` output of `point outputs`.
 * Mirrors `mkOutputVarKey(CONFORMANCE_POINT_TYPE_ID,
 * ConformancePointOutputName.Sealed)`.
 */
inline constexpr char kConformancePointSealedOutputKey[] = "__out.struct:<Point>.sealed";

/**
 * `x` of the `Point` `point outputs` writes to `open`. Mirrors
 * `CONFORMANCE_POINT_OUTPUTS_READING.open.x`.
 */
inline constexpr mc_number_t kConformancePointOpenX = 5.5;

/**
 * `y` of the `Point` `point outputs` writes to `open`. Mirrors
 * `CONFORMANCE_POINT_OUTPUTS_READING.open.y`.
 */
inline constexpr mc_number_t kConformancePointOpenY = -1.5;

/**
 * `x` of the `Point` `point outputs` writes to `sealed`. Mirrors
 * `CONFORMANCE_POINT_OUTPUTS_READING.sealed.x`.
 */
inline constexpr mc_number_t kConformancePointSealedX = 6.25;

/**
 * `y` of the `Point` `point outputs` writes to `sealed`. Mirrors
 * `CONFORMANCE_POINT_OUTPUTS_READING.sealed.y`.
 */
inline constexpr mc_number_t kConformancePointSealedY = 0.75;

/** Number of conformance host-action bindings the profile registers. */
inline constexpr uint32_t kConformanceHostActionBindingCount = 32;

/** Number of conformance host-function bindings the profile registers. */
inline constexpr uint32_t kConformanceHostFuncBindingCount = 7;

/**
 * Arg-buffer slot of the value argument of `echo`, `emit`, `defer echo`,
 * `defer read`, `emit text`, and `emit flag`.
 */
inline constexpr uint32_t kConformanceValueSlot = 0;

/** Arg-buffer slot of the whole-tick count of `defer echo`. */
inline constexpr uint32_t kDeferEchoTicksSlot = 1;

/** Arg-buffer slot of the whole-tick count of `defer fail`. */
inline constexpr uint32_t kDeferFailTicksSlot = 0;

/** Arg-buffer slot of the whole-tick period of `signal`. */
inline constexpr uint32_t kSignalPeriodSlot = 0;

/** Arg-buffer slot of the whole-tick count of `defer cancel`. */
inline constexpr uint32_t kDeferCancelTicksSlot = 0;

/** Arg-buffer slot of the whole-tick count of `defer read`. */
inline constexpr uint32_t kDeferReadTicksSlot = 1;

/** Arg-buffer slot of the left operand of a binary operator overload. */
inline constexpr uint32_t kOperatorLhsSlot = 0;

/** Arg-buffer slot of the right operand of a binary operator overload. */
inline constexpr uint32_t kOperatorRhsSlot = 1;

/** Arg-buffer slot of the signal a shaper reads. */
inline constexpr uint32_t kShaperSignalSlot = 0;

/** Arg-buffer slot of the value argument of `start`. */
inline constexpr uint32_t kStartValueSlot = 0;

/** Whole ticks between a `start` call and its work completing. */
inline constexpr uint32_t kStartTicks = 1;

/** Whole ticks between a `defer invert` dispatch and its handle resolving. */
inline constexpr uint32_t kDeferInvertTicks = 2;

/** Whole ticks between a `defer double` dispatch and its handle resolving. */
inline constexpr uint32_t kDeferDoubleTicks = 1;

/** Count `counter` holds at a just-reset call site; its first read returns one more. */
inline constexpr mc_number_t kCounterStart = 0;

/** Whole-tick count a deferred call waits, or a signal's period, when the argument carries none. */
inline constexpr uint32_t kDefaultWholeTicks = 1;

/** Value `signal` delivers on a tick it is present: falsy, so only a presence gate fires on it. */
inline constexpr mc_number_t kSignalValue = 0;

/** Error code `defer fail` rejects its handle with. */
inline constexpr ErrorCode kDeferFailCode = ErrorCode::HostError;

/** How a deferred call settles the handle it was dispatched on. */
enum class DeferredOutcome {
  /** Resolve the handle to the value the call captured. */
  Resolve,
  /** Reject the handle with {@link kDeferFailCode}. */
  Reject,
  /** Cancel the handle. */
  Cancel,
  /** Construct the `Point` reading at settle time and resolve the handle to it. */
  ResolvePoint,
  /** Record the `start` call as finished and resolve the handle to the value it captured. */
  FinishStart,
};

class ConformanceWorld;

/**
 * The world, heap, type registry, and GC roots the `defer point` binding
 * reaches: the world to park the settlement in, and the heap, registry, and
 * roots to construct the managed `Point` reading at settle time. The caller
 * fills every field before the first settlement is due.
 */
struct ConformancePointEnv {
  ConformanceWorld* world = nullptr;
  ManagedHeap* heap = nullptr;
  const TypeRegistry* types = nullptr;
  GcRoots* roots = nullptr;
};

/**
 * Builds one closed `Point` struct carrying `x` and `y`: resolves the atom's
 * program type index, allocates the managed struct, and writes the two number
 * field slots. Returns nil when the env is incomplete, the program's type
 * table carries no `Point` atom entry, or the heap cannot back the allocation.
 */
inline Value buildConformancePointAt(const ConformancePointEnv& env, mc_number_t x, mc_number_t y) {
  if (env.heap == nullptr || env.types == nullptr) {
    return kNilValue;
  }
  const uint32_t typeIdx = env.types->findAtomType(kConformancePointAtomId);
  if (typeIdx == kNoTypeIdx) {
    return kNilValue;
  }
  Value out;
  if (!env.heap->newStruct(typeIdx, kConformancePointSlotCount, env.roots, out)) {
    return kNilValue;
  }
  StructObject* obj = env.heap->structOf(out);
  env.heap->structSet(obj, kConformancePointFieldX, Value::number(x));
  env.heap->structSet(obj, kConformancePointFieldY, Value::number(y));
  return out;
}

/** Builds one `Point` struct reading, the value every settled `defer point` resolves to. */
inline Value buildConformancePoint(const ConformancePointEnv& env) {
  return buildConformancePointAt(env, kConformancePointX, kConformancePointY);
}

/**
 * Deterministic world the conformance host actions run against: the pending
 * deferred settlements and the finished calls of `start`. It owns no clock and no random stream,
 * so two runs of one program over one schedule observe the same world.
 *
 * Register it as the `hostData` of the profile's bindings and call
 * {@link settleDue} with the ordinal of the think that is about to run, before
 * running it. Mirrors `ConformanceWorld` in
 * external/wendoo-lang/packages/conformance/src/profile.ts.
 */
class ConformanceWorld {
public:
  /**
   * Settles every deferred call due at or before `tick`, oldest dispatch first,
   * each by the outcome it was recorded with.
   *
   * @param tick - 1-based ordinal of the think about to run.
   */
  void settleDue(uint32_t tick) {
    std::vector<Pending> due;
    std::vector<Pending> rest;
    for (const Pending& entry : pending_) {
      if (entry.dueTick <= tick) {
        due.push_back(entry);
      } else {
        rest.push_back(entry);
      }
    }
    pending_ = rest;
    for (const Pending& entry : due) {
      switch (entry.outcome) {
      case DeferredOutcome::Reject:
        entry.handle.reject(kDeferFailCode);
        break;
      case DeferredOutcome::Cancel:
        entry.handle.cancel();
        break;
      case DeferredOutcome::ResolvePoint:
        entry.handle.resolve(buildConformancePoint(*entry.pointEnv));
        break;
      case DeferredOutcome::FinishStart:
        finishedStarts_.push_back(entry.value);
        finishedStarts_.push_back(entry.startCount);
        entry.handle.resolve(entry.value);
        break;
      case DeferredOutcome::Resolve:
        entry.handle.resolve(entry.value);
        break;
      }
    }
  }

  /**
   * Records a settlement due `ticks` thinks after the think of ordinal
   * `dispatchTick`.
   *
   * @param dispatchTick - Ordinal of the think the deferred call was dispatched on.
   * @param ticks - Whole ticks between the dispatch and the settlement.
   * @param handle - Handle the deferred call was dispatched on.
   * @param value - Value a resolving settlement carries.
   * @param outcome - How the settlement settles the handle.
   */
  void defer(uint32_t dispatchTick, uint32_t ticks, AsyncHandle handle, const Value& value,
             DeferredOutcome outcome) {
    pending_.push_back(Pending{dispatchTick + ticks, handle, value, outcome});
  }

  /**
   * Records a `Point`-resolving settlement due `ticks` thinks after the think
   * of ordinal `dispatchTick`. The reading is built by
   * {@link buildConformancePoint} at settle time. `env` must outlive the
   * settlement.
   *
   * @param dispatchTick - Ordinal of the think the deferred call was dispatched on.
   * @param ticks - Whole ticks between the dispatch and the settlement.
   * @param handle - Handle the deferred call was dispatched on.
   * @param env - Heap, type registry, and roots the settle-time construction uses.
   */
  void deferPoint(uint32_t dispatchTick, uint32_t ticks, AsyncHandle handle,
                  const ConformancePointEnv& env) {
    pending_.push_back(
        Pending{dispatchTick + ticks, handle, kNilValue, DeferredOutcome::ResolvePoint, &env});
  }

  /**
   * Records a `start` call whose work completes {@link kStartTicks} thinks after
   * the think of ordinal `dispatchTick`.
   *
   * @param dispatchTick - Ordinal of the think the call was dispatched on.
   * @param handle - Handle the call was given.
   * @param value - The call's own copy of its argument, a number.
   * @param count - Number of the call at its call site.
   */
  void deferStart(uint32_t dispatchTick, AsyncHandle handle, const Value& value,
                  const Value& count) {
    pending_.push_back(Pending{dispatchTick + kStartTicks, handle, value,
                               DeferredOutcome::FinishStart, nullptr, count});
  }

  /**
   * The value and the number of each `start` call finished since the last call
   * of this method, flat and in the order the calls finished.
   */
  std::vector<Value> takeFinishedStarts() {
    std::vector<Value> readings;
    readings.swap(finishedStarts_);
    return readings;
  }

private:
  struct Pending {
    uint32_t dueTick;
    AsyncHandle handle;
    Value value;
    DeferredOutcome outcome;
    /** Construction env of a `ResolvePoint` settlement; null for every other outcome. */
    const ConformancePointEnv* pointEnv = nullptr;
    /** Number of a `FinishStart` call at its call site; nil for every other outcome. */
    Value startCount = kNilValue;
  };

  std::vector<Pending> pending_;
  std::vector<Value> finishedStarts_;
};

namespace conformance_detail {

/** Whole-tick count carried by the argument at `slot`, or the default when it carries none. */
inline uint32_t wholeTicksArg(Span<const Value> args, uint32_t slot) {
  if (slot >= args.size() || !args[slot].isNumber()) {
    return kDefaultWholeTicks;
  }
  return static_cast<uint32_t>(args[slot].asNumber());
}

/** The value argument at `slot`, or nil when the buffer has no such slot. */
inline Value valueArg(Span<const Value> args, uint32_t slot) {
  return slot >= args.size() ? kNilValue : args[slot];
}

inline Value execEcho(void*, ExecutionContext&, Span<const Value> args) {
  return valueArg(args, kConformanceValueSlot);
}

inline Value execEmit(void*, ExecutionContext&, Span<const Value>) { return kVoidValue; }

inline Status execDeferEcho(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                            AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  const Value value = valueArg(args, kConformanceValueSlot);
  if (world == nullptr) {
    handle.resolve(value);
    return Status::ok();
  }
  world->defer(ctx.currentTick, wholeTicksArg(args, kDeferEchoTicksSlot), handle, value,
               DeferredOutcome::Resolve);
  return Status::ok();
}

inline Status execDeferFail(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                            AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  if (world == nullptr) {
    handle.reject(kDeferFailCode);
    return Status::ok();
  }
  world->defer(ctx.currentTick, wholeTicksArg(args, kDeferFailTicksSlot), handle, kNilValue,
               DeferredOutcome::Reject);
  return Status::ok();
}

inline Status execDeferCancel(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                              AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  if (world == nullptr) {
    handle.cancel();
    return Status::ok();
  }
  world->defer(ctx.currentTick, wholeTicksArg(args, kDeferCancelTicksSlot), handle, kNilValue,
               DeferredOutcome::Cancel);
  return Status::ok();
}

inline Status execDeferRead(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                            AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  const Value value = valueArg(args, kConformanceValueSlot);
  if (world == nullptr) {
    handle.resolve(value);
    return Status::ok();
  }
  world->defer(ctx.currentTick, wholeTicksArg(args, kDeferReadTicksSlot), handle, value,
               DeferredOutcome::Resolve);
  return Status::ok();
}

/** Whether `value` carries a number that is not a NaN. */
inline bool isValidNumber(const Value& value) {
  return value.isNumber() && value.asNumber() == value.asNumber();
}

/** The sum of the two operand slots; nil when either operand or the sum is not a number. */
inline Value operandSum(Span<const Value> args) {
  const Value lhs = valueArg(args, kOperatorLhsSlot);
  const Value rhs = valueArg(args, kOperatorRhsSlot);
  if (!isValidNumber(lhs) || !isValidNumber(rhs)) {
    return kNilValue;
  }
  const mc_number_t sum = lhs.asNumber() + rhs.asNumber();
  return sum == sum ? Value::number(sum) : kNilValue;
}

inline Status execDeferAdd(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                           AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  const Value sum = operandSum(args);
  if (world == nullptr) {
    handle.resolve(sum);
    return Status::ok();
  }
  world->defer(ctx.currentTick, kDefaultWholeTicks, handle, sum, DeferredOutcome::Resolve);
  return Status::ok();
}

inline Status execDeferPoint(void* hostData, ExecutionContext& ctx, Span<const Value>,
                             AsyncHandle handle) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  if (env == nullptr || env->world == nullptr) {
    handle.resolve(env == nullptr ? kNilValue : buildConformancePoint(*env));
    return Status::ok();
  }
  env->world->deferPoint(ctx.currentTick, kDefaultWholeTicks, handle, *env);
  return Status::ok();
}

/**
 * The replay env behind a live anchor host object, or null when there is no
 * replay env or the world destroyed the object.
 */
inline ConformanceNativeEnv* resolveAnchorEnv() {
  ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (env == nullptr || env->anchorDestroyed) {
    return nullptr;
  }
  return env;
}

/**
 * Reads an `Anchor` field off the live anchor host object, `at` as a fresh
 * `Point` snapshot of its `x` and `y`; nil without one, a declared field, or,
 * for `at`, a construction env that can build the snapshot.
 */
inline Value anchorFieldGetter(const ExecutionContext&, const Value& /*source*/, uint32_t fieldId) {
  const ConformanceNativeEnv* env = resolveAnchorEnv();
  if (env == nullptr) {
    return kNilValue;
  }
  if (fieldId == kConformanceAnchorFieldX) {
    return Value::number(env->anchorX);
  }
  if (fieldId == kConformanceAnchorFieldY) {
    return Value::number(env->anchorY);
  }
  if (fieldId == kConformanceAnchorFieldAt && env->pointEnv != nullptr) {
    return buildConformancePointAt(*env->pointEnv, env->anchorX, env->anchorY);
  }
  return kNilValue;
}

/**
 * Reads the number in field slot `fieldId` of a managed struct value through
 * `env`'s heap into `out`. Returns false when the env is incomplete or the
 * value carries no such number.
 */
inline bool managedFieldNumber(const ConformancePointEnv& env, const Value& value, uint32_t fieldId,
                               mc_number_t& out) {
  if (env.heap == nullptr || env.types == nullptr || !value.isStruct() ||
      !env.types->isManagedStructType(value.typeId())) {
    return false;
  }
  const Value field = env.heap->structGet(env.heap->structOf(value), fieldId);
  if (!field.isNumber()) {
    return false;
  }
  out = field.asNumber();
  return true;
}

/**
 * Writes an `Anchor` field of the live anchor host object, `at` by taking both
 * fields of a `Point`; rejects without one, a value of the field's kind, or a
 * declared field.
 */
inline bool anchorFieldSetter(const Value& /*source*/, uint32_t fieldId, const Value& value) {
  ConformanceNativeEnv* env = resolveAnchorEnv();
  if (env == nullptr) {
    return false;
  }
  if (fieldId == kConformanceAnchorFieldAt) {
    mc_number_t x = 0;
    mc_number_t y = 0;
    if (env->pointEnv == nullptr ||
        !managedFieldNumber(*env->pointEnv, value, kConformancePointFieldX, x) ||
        !managedFieldNumber(*env->pointEnv, value, kConformancePointFieldY, y)) {
      return false;
    }
    env->anchorX = x;
    env->anchorY = y;
    return true;
  }
  if (!value.isNumber()) {
    return false;
  }
  if (fieldId == kConformanceAnchorFieldX) {
    env->anchorX = value.asNumber();
    return true;
  }
  if (fieldId == kConformanceAnchorFieldY) {
    env->anchorY = value.asNumber();
    return true;
  }
  return false;
}

/** Resolves the current target object's token, counting the call: first the first object, then the
 * later one. */
inline uint32_t resolveTargetToken(ConformanceNativeEnv& env) {
  env.targetResolutions += 1;
  return env.targetResolutions == 1 ? kConformanceTargetFirstToken : kConformanceTargetLaterToken;
}

/**
 * Reads a `Target` field through the object the value designates, resolving
 * the lazy resolver token on every read of an unassigned value; nil without
 * an env or a declared field.
 */
inline Value targetFieldGetter(const ExecutionContext&, const Value& source, uint32_t fieldId) {
  ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (env == nullptr || fieldId != kConformanceTargetFieldValue) {
    return kNilValue;
  }
  uint32_t token = source.structHandle();
  if (token == kConformanceTargetResolverToken) {
    token = resolveTargetToken(*env);
  }
  if (token == kConformanceTargetFirstToken) {
    return Value::number(kConformanceTargetFirstValue);
  }
  if (token == kConformanceTargetLaterToken) {
    return Value::number(kConformanceTargetLaterValue);
  }
  return kNilValue;
}

/**
 * Snapshot hook of the `Target` type: a deep copy materializes the lazy
 * resolver token to the concrete object token it resolves to; a value already
 * carrying an object token passes through unchanged.
 */
inline Value targetSnapshot(const Value& source) {
  ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (env == nullptr || source.structHandle() != kConformanceTargetResolverToken) {
    return source;
  }
  return Value::structValue(source.typeId(), resolveTargetToken(*env));
}

inline Status execDeferAnchor(void* hostData, ExecutionContext& ctx, Span<const Value>,
                              AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  const Value reading = Value::structValue(kConformanceAnchorAtomId, kConformanceAnchorToken);
  if (world == nullptr) {
    handle.resolve(reading);
    return Status::ok();
  }
  world->defer(ctx.currentTick, kDefaultWholeTicks, handle, reading, DeferredOutcome::Resolve);
  return Status::ok();
}

inline Status execDeferTarget(void* hostData, ExecutionContext& ctx, Span<const Value>,
                              AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  const Value reading =
      Value::structValue(kConformanceTargetAtomId, kConformanceTargetResolverToken);
  if (world == nullptr) {
    handle.resolve(reading);
    return Status::ok();
  }
  world->defer(ctx.currentTick, kDefaultWholeTicks, handle, reading, DeferredOutcome::Resolve);
  return Status::ok();
}

/**
 * Reads a `Marker` field off the world's anchor host object whether or not it
 * was destroyed, so only the type's existence hook reports the destruction;
 * nil without a replay env or a declared field.
 */
inline Value markerFieldGetter(const ExecutionContext&, const Value& /*source*/, uint32_t fieldId) {
  const ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (env == nullptr || fieldId != kConformanceMarkerFieldX) {
    return kNilValue;
  }
  return Value::number(env->anchorX);
}

/** Existence hook of the `Marker` type: whether the world's anchor host object is live. */
inline bool markerExists(const Value& /*source*/) { return resolveAnchorEnv() != nullptr; }

/**
 * Reads the index the managed `Gauge` value `source` names into `out`. Returns
 * false without a replay env or when its `index` slot holds no number.
 */
inline bool gaugeIndexOf(const Value& source, mc_number_t& out) {
  const ConformanceNativeEnv* env = gConformanceNativeEnv;
  return env != nullptr && env->pointEnv != nullptr &&
         managedFieldNumber(*env->pointEnv, source, kConformanceGaugeFieldIndex, out);
}

/**
 * Reads a `Gauge` field: `index` off the value's own slot, `level` off the
 * world's gauge the value names; nil for a value naming no gauge or a field the
 * type does not declare.
 */
inline Value gaugeFieldGetter(const ExecutionContext&, const Value& source, uint32_t fieldId) {
  const ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (fieldId == kConformanceGaugeFieldIndex && env != nullptr && env->pointEnv != nullptr) {
    const ManagedHeap& heap = *env->pointEnv->heap;
    return heap.structGet(heap.structOf(source), kConformanceGaugeFieldIndex);
  }
  mc_number_t index = 0;
  if (fieldId != kConformanceGaugeFieldLevel || !gaugeIndexOf(source, index)) {
    return kNilValue;
  }
  const auto level = env->gaugeLevels.find(index);
  return Value::number(level == env->gaugeLevels.end() ? kConformanceGaugeStartLevel
                                                       : level->second);
}

/**
 * Writes a number to `level` of the world's gauge the value names, leaving the
 * value's own slots untouched; rejects every other field, a value that is not a
 * number, and a value naming no gauge.
 */
inline bool gaugeFieldSetter(const Value& source, uint32_t fieldId, const Value& value) {
  mc_number_t index = 0;
  if (fieldId != kConformanceGaugeFieldLevel || !value.isNumber() || !gaugeIndexOf(source, index)) {
    return false;
  }
  gConformanceNativeEnv->gaugeLevels[index] = value.asNumber();
  return true;
}

/**
 * Reads a `Mount` field: `anchor` as an `Anchor` value over the world's anchor
 * host object, and `stores` as the count of calls of the type's field setter;
 * nil without a replay env or a declared field.
 */
inline Value mountFieldGetter(const ExecutionContext&, const Value& /*source*/, uint32_t fieldId) {
  const ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (env == nullptr) {
    return kNilValue;
  }
  if (fieldId == kConformanceMountFieldAnchor) {
    return Value::structValue(kConformanceAnchorAtomId, kConformanceAnchorToken);
  }
  return fieldId == kConformanceMountFieldStores
             ? Value::number(static_cast<mc_number_t>(env->mountStores))
             : kNilValue;
}

/** Field setter of the `Mount` type: counts the call and rejects the store. */
inline bool mountFieldSetter(const Value& /*source*/, uint32_t /*fieldId*/,
                             const Value& /*value*/) {
  if (gConformanceNativeEnv != nullptr) {
    gConformanceNativeEnv->mountStores += 1;
  }
  return false;
}

/** Returns a fresh `Mount` value. */
inline Value execMountedRig(void*, ExecutionContext&, Span<const Value>) {
  return Value::structValue(kConformanceMountAtomId, kConformanceAnchorToken);
}

/** Returns a fresh `Marker` value over the world's one anchor host object. */
inline Value execMarker(void*, ExecutionContext&, Span<const Value>) {
  return Value::structValue(kConformanceMarkerAtomId, kConformanceAnchorToken);
}

/** Destroys the world's one anchor host object, so every later field hook of the type resolves
 * nothing. */
inline Value execDestroyAnchor(void*, ExecutionContext&, Span<const Value>) {
  ConformanceNativeEnv* env = gConformanceNativeEnv;
  if (env != nullptr) {
    env->anchorDestroyed = true;
  }
  return kVoidValue;
}

/** Returns the number not-a-number. */
inline Value execNotANumber(void*, ExecutionContext&, Span<const Value>) {
  return Value::number(std::numeric_limits<mc_number_t>::quiet_NaN());
}

/**
 * Writes a fresh `Point` carrying `x` and `y` to the output whose rule-variable
 * key is the `keyLength`-byte `key`, on the rule bound to the dispatch. A
 * failed allocation drops the write.
 */
inline void writePointOutput(const ConformancePointEnv& env, ExecutionContext& ctx, const char* key,
                             uint32_t keyLength, mc_number_t x, mc_number_t y) {
  const Value point = buildConformancePointAt(env, x, y);
  if (point.isNil()) {
    return;
  }
  ManagedHeap::Pin pinPoint(*env.heap, point);
  Value name;
  if (!env.heap->newString(key, keyLength, env.roots, name)) {
    return;
  }
  setRuleVariable(ctx, *env.heap, env.roots, name, point);
}

/** Writes a fresh `Point` to each of the two outputs of `point outputs`, then returns true. */
inline Value execPointOutputs(void* hostData, ExecutionContext& ctx, Span<const Value>) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  if (env != nullptr && env->heap != nullptr) {
    writePointOutput(*env, ctx, kConformancePointOpenOutputKey,
                     sizeof(kConformancePointOpenOutputKey) - 1, kConformancePointOpenX,
                     kConformancePointOpenY);
    writePointOutput(*env, ctx, kConformancePointSealedOutputKey,
                     sizeof(kConformancePointSealedOutputKey) - 1, kConformancePointSealedX,
                     kConformancePointSealedY);
  }
  return kTrueValue;
}

/**
 * Reads the number in field `fieldId` of a managed `Point` operand into `out`.
 * Returns false when the env is incomplete or the operand carries no such
 * number.
 */
inline bool pointFieldNumber(const ConformancePointEnv& env, const Value& operand, uint32_t fieldId,
                             mc_number_t& out) {
  if (env.heap == nullptr || env.types == nullptr || !operand.isStruct() ||
      !env.types->isManagedStructType(operand.typeId())) {
    return false;
  }
  const Value field = env.heap->structGet(env.heap->structOf(operand), fieldId);
  if (!field.isNumber()) {
    return false;
  }
  out = field.asNumber();
  return true;
}

inline Status execPointAdd(void* hostData, ExecutionContext&, Span<const Value> args,
                           Value& result) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  if (env == nullptr) {
    result = kNilValue;
    return Status::ok();
  }
  const Value lhs = valueArg(args, kOperatorLhsSlot);
  const Value rhs = valueArg(args, kOperatorRhsSlot);
  mc_number_t lhsX = 0;
  mc_number_t lhsY = 0;
  mc_number_t rhsX = 0;
  mc_number_t rhsY = 0;
  if (!pointFieldNumber(*env, lhs, kConformancePointFieldX, lhsX) ||
      !pointFieldNumber(*env, lhs, kConformancePointFieldY, lhsY) ||
      !pointFieldNumber(*env, rhs, kConformancePointFieldX, rhsX) ||
      !pointFieldNumber(*env, rhs, kConformancePointFieldY, rhsY)) {
    result = kNilValue;
    return Status::ok();
  }
  result = buildConformancePointAt(*env, lhsX + rhsX, lhsY + rhsY);
  return Status::ok();
}

/**
 * `eq` over two `Point` operands: true exactly when both carry `Point` readings
 * whose `x` fields are equal numbers and whose `y` fields are equal numbers;
 * false when either carries none, nil included.
 */
inline Status execPointEqual(void* hostData, ExecutionContext&, Span<const Value> args,
                             Value& result) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  result = kFalseValue;
  if (env == nullptr) {
    return Status::ok();
  }
  const Value lhs = valueArg(args, kOperatorLhsSlot);
  const Value rhs = valueArg(args, kOperatorRhsSlot);
  mc_number_t lhsX = 0;
  mc_number_t lhsY = 0;
  mc_number_t rhsX = 0;
  mc_number_t rhsY = 0;
  if (pointFieldNumber(*env, lhs, kConformancePointFieldX, lhsX) &&
      pointFieldNumber(*env, lhs, kConformancePointFieldY, lhsY) &&
      pointFieldNumber(*env, rhs, kConformancePointFieldX, rhsX) &&
      pointFieldNumber(*env, rhs, kConformancePointFieldY, rhsY)) {
    result = Value::boolean(lhsX == rhsX && lhsY == rhsY);
  }
  return Status::ok();
}

inline Value execEmitText(void*, ExecutionContext&, Span<const Value> args) {
  return valueArg(args, kConformanceValueSlot);
}

inline Value execEmitFlag(void*, ExecutionContext&, Span<const Value> args) {
  return valueArg(args, kConformanceValueSlot);
}

inline Value execFault(void*, ExecutionContext&, Span<const Value>) {
  return Value::error(ErrorCode::ScriptError);
}

inline Value execSignal(void*, ExecutionContext& ctx, Span<const Value> args) {
  const uint32_t period = wholeTicksArg(args, kSignalPeriodSlot);
  return ctx.currentTick % period == 0 ? Value::number(kSignalValue) : kNilValue;
}

inline void counterPageEntered(void*, ExecutionContext& ctx) {
  ctx.setCallSiteState(Value::number(kCounterStart));
}

inline Value execCounter(void*, ExecutionContext& ctx, Span<const Value>) {
  const mc_number_t stored = ctx.hasCallSiteState() && ctx.callSiteState().isNumber()
                                 ? ctx.callSiteState().asNumber()
                                 : kCounterStart;
  const Value next = Value::number(stored + 1);
  ctx.setCallSiteState(next);
  return next;
}

/** Adds one to the count its call site keeps, from 0, and returns the count. */
inline Status execTally(void*, ExecutionContext& ctx, Span<const Value>, Value& result) {
  const mc_number_t count = ctx.hasCallSiteState() ? ctx.callSiteState().asNumber() : 0;
  result = Value::number(count + 1);
  ctx.setCallSiteState(result);
  return Status::ok();
}

inline Value execAnyZero(void*, ExecutionContext&, Span<const Value>) { return Value::number(0); }

inline Value execAnyFalse(void*, ExecutionContext&, Span<const Value>) { return kFalseValue; }

inline Value execAnyEmptyText(void* hostData, ExecutionContext&, Span<const Value>) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  Value text;
  if (env == nullptr || env->heap == nullptr || !env->heap->newString("", 0, env->roots, text)) {
    return kNilValue;
  }
  return text;
}

/**
 * Allocates an empty list of numbers into `out`, typed by the program's
 * `List<Number>` entry when it has one. Returns false when the env is
 * incomplete or the heap cannot back it.
 */
inline bool newNumberList(const ConformancePointEnv& env, Value& out) {
  if (env.heap == nullptr || env.types == nullptr) {
    return false;
  }
  const uint32_t numberTypeIdx =
      env.types->findAtomType(static_cast<uint32_t>(CoreTypeAtomId::Number));
  const uint32_t listTypeIdx =
      numberTypeIdx == kNoTypeIdx ? kNoTypeIdx : env.types->findListType(numberTypeIdx);
  return env.heap->newList(listTypeIdx, env.roots, out);
}

inline Value execEmptyList(void* hostData, ExecutionContext&, Span<const Value>) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  Value list;
  return env != nullptr && newNumberList(*env, list) ? list : kNilValue;
}

/**
 * Counts the call at its call site as `tally` does, and leaves the world to
 * finish it {@link kStartTicks} later with the argument copied here.
 */
inline Status execStart(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                        AsyncHandle handle) {
  Value count;
  const Status counted = execTally(hostData, ctx, args, count);
  if (!counted.isOk()) {
    return counted;
  }
  const Value value = valueArg(args, kStartValueSlot);
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  if (world == nullptr) {
    handle.resolve(value);
    return Status::ok();
  }
  world->deferStart(ctx.currentTick, handle, value, count);
  return Status::ok();
}

/**
 * Takes the `start` calls the world has finished since this function last ran,
 * as one list of numbers holding the value and the count of each in turn.
 */
inline Status execFinishedStarts(void* hostData, ExecutionContext&, Span<const Value>,
                                 Value& result) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  if (env == nullptr || !newNumberList(*env, result)) {
    return Status::fail(ErrorCode::HostError);
  }
  ManagedHeap::Pin pinResult(*env->heap, result);
  if (env->world == nullptr) {
    return Status::ok();
  }
  for (const Value& reading : env->world->takeFinishedStarts()) {
    if (!env->heap->listPush(env->heap->list(result), reading, env->roots)) {
      return Status::fail(ErrorCode::StackOverflow);
    }
  }
  return Status::ok();
}

/** The body of `emit when` and `read when`: the WHEN result a read at the call gets. */
inline Value execWhenResult(void* hostData, ExecutionContext& ctx, Span<const Value>) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  return env != nullptr && env->heap != nullptr ? getWhenResult(ctx, *env->heap) : kNilValue;
}

/** Index in a `hook clock` call site's state of the clock its page-entered hook last read. */
inline constexpr int32_t kHookClockEnteredIndex = 0;
/** Index in a `hook clock` call site's state of the clock its page-exited hook last read. */
inline constexpr int32_t kHookClockExitedIndex = 1;

/**
 * Stores the clock on `ctx` (`time`, `dt` and tick, in that order) at `index` of
 * the call site's state, a two-entry list whose entries are nil until their hook
 * runs. A failed allocation leaves the state as it was.
 */
inline void recordHookClock(void* hostData, ExecutionContext& ctx, int32_t index) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  Value clock;
  if (env == nullptr || !newNumberList(*env, clock)) {
    return;
  }
  ManagedHeap& heap = *env->heap;
  ManagedHeap::Pin pinClock(heap, clock);
  for (const mc_number_t reading : {ctx.time, ctx.dt, static_cast<mc_number_t>(ctx.currentTick)}) {
    if (!heap.listPush(heap.list(clock), Value::number(reading), env->roots)) {
      return;
    }
  }
  if (!ctx.hasCallSiteState()) {
    Value state;
    if (!heap.newList(kNoTypeIdx, env->roots, state)) {
      return;
    }
    ManagedHeap::Pin pinState(heap, state);
    if (!heap.listPush(heap.list(state), kNilValue, env->roots) ||
        !heap.listPush(heap.list(state), kNilValue, env->roots)) {
      return;
    }
    if (!ctx.setCallSiteState(state)) {
      return;
    }
  }
  heap.listSet(heap.list(ctx.callSiteState()), index, clock);
}

inline void hookClockPageEntered(void* hostData, ExecutionContext& ctx) {
  recordHookClock(hostData, ctx, kHookClockEnteredIndex);
}

inline void hookClockPageExited(void* hostData, ExecutionContext& ctx) {
  recordHookClock(hostData, ctx, kHookClockExitedIndex);
}

/** The readings the call site holds: the entered clock's, then the exited clock's. */
inline Value execHookClock(void* hostData, ExecutionContext& ctx, Span<const Value>) {
  ConformancePointEnv* env = static_cast<ConformancePointEnv*>(hostData);
  Value readings;
  if (env == nullptr || !newNumberList(*env, readings)) {
    return kNilValue;
  }
  if (!ctx.hasCallSiteState()) {
    return readings;
  }
  ManagedHeap& heap = *env->heap;
  ManagedHeap::Pin pinReadings(heap, readings);
  for (const int32_t index : {kHookClockEnteredIndex, kHookClockExitedIndex}) {
    const Value clock = heap.listGet(heap.list(ctx.callSiteState()), index);
    if (!clock.isList()) {
      continue;
    }
    for (uint32_t i = 0; i < heap.list(clock)->size; i++) {
      if (!heap.listPush(heap.list(readings), heap.list(clock)->items[i], env->roots)) {
        return kNilValue;
      }
    }
  }
  return readings;
}

/** A `Ring` struct carrying `x` and `next` in `out`; false when the heap cannot back it. */
inline bool newRing(const ConformancePointEnv& env, mc_number_t x, const Value& next, Value& out) {
  const uint32_t typeIdx = env.types->findAtomType(kConformanceRingAtomId);
  if (!env.heap->newStruct(typeIdx == kNoTypeIdx ? kConformanceRingAtomId : typeIdx,
                           kConformanceRingSlotCount, env.roots, out)) {
    return false;
  }
  StructObject* obj = env.heap->structOf(out);
  env.heap->structSet(obj, kConformanceRingFieldX, Value::number(x));
  env.heap->structSet(obj, kConformanceRingFieldNext, next);
  return true;
}

/**
 * A fresh `Ring` value whose `next` is itself, with the added fields `held` and
 * `again` both holding one second `Ring` value whose `next` is the first; nil
 * when the env is incomplete or the heap cannot back it.
 */
inline Value execRing(void* hostData, ExecutionContext&, Span<const Value>) {
  const ConformancePointEnv* env = static_cast<const ConformancePointEnv*>(hostData);
  Value ring;
  if (env == nullptr || env->heap == nullptr || env->types == nullptr ||
      !newRing(*env, kConformanceRingOuterX, kNilValue, ring)) {
    return kNilValue;
  }
  ManagedHeap& heap = *env->heap;
  ManagedHeap::Pin pinRing(heap, ring);
  heap.structSet(heap.structOf(ring), kConformanceRingFieldNext, ring);
  Value held;
  if (!newRing(*env, kConformanceRingHeldX, ring, held)) {
    return kNilValue;
  }
  ManagedHeap::Pin pinHeld(heap, held);
  for (const char* addedName : kConformanceRingAddedNames) {
    Value name;
    if (!heap.newString(addedName, static_cast<uint32_t>(std::strlen(addedName)), env->roots,
                        name)) {
      return kNilValue;
    }
    ManagedHeap::Pin pinName(heap, name);
    const MapKey key{false, true, 0, name.managedStringHandle()};
    if (!heap.structSetAdded(heap.structOf(ring), key, held, env->roots)) {
      return kNilValue;
    }
  }
  return ring;
}

/** Fails every dispatch before its body returns, so the VM frees the handle. */
inline Status execAsyncFault(void*, ExecutionContext&, Span<const Value>, AsyncHandle) {
  return Status::fail(ErrorCode::ScriptError);
}

/** Resolves `value` on `handle` `ticks` thinks from now, or at once when there is no world. */
inline Status resolveAfter(void* hostData, const ExecutionContext& ctx, uint32_t ticks,
                           const Value& value, AsyncHandle handle) {
  ConformanceWorld* world = static_cast<ConformanceWorld*>(hostData);
  if (world == nullptr) {
    handle.resolve(value);
    return Status::ok();
  }
  world->defer(ctx.currentTick, ticks, handle, value, DeferredOutcome::Resolve);
  return Status::ok();
}

inline Status execDeferInvert(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                              AsyncHandle handle) {
  const Value signal = valueArg(args, kShaperSignalSlot);
  const Value inverted = Value::boolean(!(signal.isBoolean() && signal.asBoolean()));
  return resolveAfter(hostData, ctx, kDeferInvertTicks, inverted, handle);
}

inline Status execDeferDouble(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                              AsyncHandle handle) {
  const Value signal = valueArg(args, kShaperSignalSlot);
  const Value doubled = signal.isNumber() ? Value::number(signal.asNumber() * 2) : kNilValue;
  return resolveAfter(hostData, ctx, kDeferDoubleTicks, doubled, handle);
}

} // namespace conformance_detail

/**
 * Builds the conformance host-action binding table over `world`, one entry per
 * profile action in registry order: echo, emit, defer echo, defer fail, fault,
 * signal, counter, defer cancel, defer read, emit text, emit flag, defer
 * point, defer anchor, defer target, emit all, destroy anchor, not a number, point
 * outputs, marker, any zero, any not a number, any false, any empty text, empty
 * list, emit when, defer invert, defer double, read when, hook clock, async
 * fault, ring, mounted rig. `world` and `pointEnv` must outlive every dispatch through the
 * table, and the caller fills `pointEnv`'s fields before the runtime starts.
 *
 * @param world - Deterministic world the deferred actions park their handles in.
 * @param pointEnv - Heap, type registry, and roots every binding that builds or reads a
 *   managed value works through.
 */
inline std::array<HostActionBinding, kConformanceHostActionBindingCount>
makeConformanceHostActionBindings(ConformanceWorld& world, ConformancePointEnv& pointEnv) {
  return {{
      {ConformanceHostActions::Echo.actionId, &conformance_detail::execEcho, nullptr, &world},
      {ConformanceHostActions::Emit.actionId, &conformance_detail::execEmit, nullptr, &world},
      {ConformanceHostActions::DeferEcho.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferEcho},
      {ConformanceHostActions::DeferFail.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferFail},
      {ConformanceHostActions::Fault.actionId, &conformance_detail::execFault, nullptr, &world},
      {ConformanceHostActions::Signal.actionId, &conformance_detail::execSignal, nullptr, &world},
      {ConformanceHostActions::Counter.actionId, &conformance_detail::execCounter,
       &conformance_detail::counterPageEntered, &world},
      {ConformanceHostActions::DeferCancel.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferCancel},
      {ConformanceHostActions::DeferRead.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferRead},
      {ConformanceHostActions::EmitText.actionId, &conformance_detail::execEmitText, nullptr,
       &world},
      {ConformanceHostActions::EmitFlag.actionId, &conformance_detail::execEmitFlag, nullptr,
       &world},
      {ConformanceHostActions::DeferPoint.actionId, nullptr, nullptr, &pointEnv,
       &conformance_detail::execDeferPoint},
      {ConformanceHostActions::DeferAnchor.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferAnchor},
      {ConformanceHostActions::DeferTarget.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferTarget},
      {ConformanceHostActions::EmitAll.actionId, &conformance_detail::execEmit, nullptr, &world},
      {ConformanceHostActions::DestroyAnchor.actionId, &conformance_detail::execDestroyAnchor,
       nullptr, &world},
      {ConformanceHostActions::NotANumber.actionId, &conformance_detail::execNotANumber, nullptr,
       &world},
      {ConformanceHostActions::PointOutputs.actionId, &conformance_detail::execPointOutputs,
       nullptr, &pointEnv},
      {ConformanceHostActions::Marker.actionId, &conformance_detail::execMarker, nullptr, &world},
      {ConformanceHostActions::AnyZero.actionId, &conformance_detail::execAnyZero, nullptr, &world},
      {ConformanceHostActions::AnyNotANumber.actionId, &conformance_detail::execNotANumber, nullptr,
       &world},
      {ConformanceHostActions::AnyFalse.actionId, &conformance_detail::execAnyFalse, nullptr,
       &world},
      {ConformanceHostActions::AnyEmptyText.actionId, &conformance_detail::execAnyEmptyText,
       nullptr, &pointEnv},
      {ConformanceHostActions::EmptyList.actionId, &conformance_detail::execEmptyList, nullptr,
       &pointEnv},
      {ConformanceHostActions::EmitWhen.actionId, &conformance_detail::execWhenResult, nullptr,
       &pointEnv},
      {ConformanceHostActions::DeferInvert.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferInvert},
      {ConformanceHostActions::DeferDouble.actionId, nullptr, nullptr, &world,
       &conformance_detail::execDeferDouble},
      {ConformanceHostActions::ReadWhen.actionId, &conformance_detail::execWhenResult, nullptr,
       &pointEnv},
      {ConformanceHostActions::HookClock.actionId, &conformance_detail::execHookClock,
       &conformance_detail::hookClockPageEntered, &pointEnv, nullptr, false, nullptr,
       &conformance_detail::hookClockPageExited},
      {ConformanceHostActions::AsyncFault.actionId, nullptr, nullptr, &world,
       &conformance_detail::execAsyncFault},
      {ConformanceHostActions::Ring.actionId, &conformance_detail::execRing, nullptr, &pointEnv},
      {ConformanceHostActions::MountedRig.actionId, &conformance_detail::execMountedRig, nullptr,
       &world},
  }};
}

/** Number of conformance native-struct bindings. */
inline constexpr uint32_t kConformanceNativeStructBindingCount = 5;

/**
 * Builds the conformance native-struct binding table: the `Anchor` type's
 * field getter and setter, the `Target` type's field getter and deep-copy
 * snapshot, the `Marker` type's field getter and existence hook, and the field
 * getters and setters of the `Gauge` and `Mount` types. The bindings of the native types key
 * on the stable type-atom ids their values carry as their typeId; the `Gauge`
 * binding keys on the type's table index in `registry`'s program, which a
 * `Gauge` constant carries. The returned array must outlive any registry it is
 * installed into, and the hooks read the replay's
 * {@link gConformanceNativeEnv}.
 */
inline std::array<NativeStructTypeBinding, kConformanceNativeStructBindingCount>
makeConformanceNativeStructBindings(const TypeRegistry& registry) {
  return {{
      {kConformanceAnchorAtomId, &conformance_detail::anchorFieldGetter,
       &conformance_detail::anchorFieldSetter, nullptr},
      {kConformanceTargetAtomId, &conformance_detail::targetFieldGetter, nullptr,
       &conformance_detail::targetSnapshot},
      {kConformanceMarkerAtomId, &conformance_detail::markerFieldGetter, nullptr, nullptr,
       &conformance_detail::markerExists},
      {registry.findAtomType(kConformanceGaugeAtomId), &conformance_detail::gaugeFieldGetter,
       &conformance_detail::gaugeFieldSetter},
      {kConformanceMountAtomId, &conformance_detail::mountFieldGetter,
       &conformance_detail::mountFieldSetter},
  }};
}

/** Number of conformance registered (atom) struct slot-count entries. */
inline constexpr uint32_t kConformanceRegisteredStructCount = 3;

/**
 * Builds the conformance registered (atom) struct slot-count table: the
 * profile's atom struct types whose values are managed. Installed on a
 * {@link TypeRegistry} so struct allocation can size a value of one and GC
 * tracing classifies it as managed. The returned array must outlive any
 * registry it is installed into.
 */
inline std::array<RegisteredStructSlotCount, kConformanceRegisteredStructCount>
makeConformanceRegisteredStructSlotCounts() {
  return {{
      {kConformancePointAtomId, kConformancePointSlotCount},
      {kConformanceGaugeAtomId, kConformanceGaugeSlotCount},
      {kConformanceRingAtomId, kConformanceRingSlotCount},
  }};
}

/** Fields of the `Point` struct type. Mirrors `ConformancePointField`. */
inline constexpr std::array<RegisteredStructField, 2> kConformancePointFields{{
    {"x", kConformancePointFieldX},
    {"y", kConformancePointFieldY},
}};

/** Fields of the `Anchor` native struct type. Mirrors `ConformanceAnchorField`. */
inline constexpr std::array<RegisteredStructField, 3> kConformanceAnchorFields{{
    {"x", kConformanceAnchorFieldX},
    {"y", kConformanceAnchorFieldY},
    {"at", kConformanceAnchorFieldAt},
}};

/** Fields of the `Target` native struct type. Mirrors `ConformanceTargetField`. */
inline constexpr std::array<RegisteredStructField, 1> kConformanceTargetFields{{
    {"value", kConformanceTargetFieldValue},
}};

/** Fields of the `Marker` native struct type. Mirrors `ConformanceMarkerField`. */
inline constexpr std::array<RegisteredStructField, 1> kConformanceMarkerFields{{
    {"x", kConformanceMarkerFieldX},
}};

/** Fields of the `Gauge` struct type. Mirrors `ConformanceGaugeField`. */
inline constexpr std::array<RegisteredStructField, 2> kConformanceGaugeFields{{
    {"index", kConformanceGaugeFieldIndex},
    {"level", kConformanceGaugeFieldLevel},
}};

/** Fields of the `Ring` struct type. Mirrors `ConformanceRingField`. */
inline constexpr std::array<RegisteredStructField, 2> kConformanceRingFields{{
    {"x", kConformanceRingFieldX},
    {"next", kConformanceRingFieldNext},
}};

/** Fields of the `Mount` native struct type. Mirrors `ConformanceMountField`. */
inline constexpr std::array<RegisteredStructField, 2> kConformanceMountFields{{
    {"anchor", kConformanceMountFieldAnchor},
    {"stores", kConformanceMountFieldStores},
}};

/**
 * Fields of the registered (atom) struct types this mirror implements, installed
 * on a {@link TypeRegistry} so `GET_FIELD` and `SET_FIELD` resolve their names.
 */
inline constexpr std::array<RegisteredStructFields, 7> kConformanceRegisteredStructFields{{
    {kConformancePointAtomId, {kConformancePointFields.data(), kConformancePointFields.size()}},
    {kConformanceAnchorAtomId, {kConformanceAnchorFields.data(), kConformanceAnchorFields.size()}},
    {kConformanceTargetAtomId, {kConformanceTargetFields.data(), kConformanceTargetFields.size()}},
    {kConformanceMarkerAtomId, {kConformanceMarkerFields.data(), kConformanceMarkerFields.size()}},
    {kConformanceGaugeAtomId, {kConformanceGaugeFields.data(), kConformanceGaugeFields.size()}},
    {kConformanceRingAtomId, {kConformanceRingFields.data(), kConformanceRingFields.size()}},
    {kConformanceMountAtomId, {kConformanceMountFields.data(), kConformanceMountFields.size()}},
}};

/**
 * Builds the conformance host-function binding table: one entry per profile
 * operator overload (`defer plus`, `point plus`, the `Point` overload of the
 * core `eq`, and `defer fault`), then `tally`, `start` and `finished starts`. `world` and
 * `pointEnv` must outlive every dispatch through the table, and the caller fills `pointEnv`'s
 * fields before the first `point plus`, `eq` or `finished starts` dispatch.
 *
 * @param world - Deterministic world the deferred overloads and `start` park their handles in.
 * @param pointEnv - Heap, type registry, and roots `point plus` and `finished starts` build their
 *   results through and `eq` reads its operands through, and the world `finished starts` reads.
 */
inline std::array<TargetHostFuncBinding, kConformanceHostFuncBindingCount>
makeConformanceHostFuncBindings(ConformanceWorld& world, ConformancePointEnv& pointEnv) {
  return {{
      {ConformanceOperators::DeferAdd, nullptr, &world, &conformance_detail::execDeferAdd},
      {ConformanceOperators::PointAdd, &conformance_detail::execPointAdd, &pointEnv},
      {ConformanceOperatorOverloads::PointEqual, &conformance_detail::execPointEqual, &pointEnv},
      {ConformanceOperators::DeferFault, nullptr, &world, &conformance_detail::execAsyncFault},
      {ConformanceHostFunctions::Tally, &conformance_detail::execTally, &world},
      {ConformanceHostFunctions::Start, nullptr, &world, &conformance_detail::execStart},
      {ConformanceHostFunctions::FinishedStarts, &conformance_detail::execFinishedStarts,
       &pointEnv},
  }};
}

} // namespace wendoo::test
