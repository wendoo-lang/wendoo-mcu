#include "doctest/doctest.h"

#include "codal/host-loop.h"
#include "codal/shared-type-atom-id.h"
#include "core/codec/program-reader.h"
#include "core/runtime/brain-runtime.h"
#include "core/runtime/core-host-functions.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/fiber-scheduler.h"
#include "core/runtime/host-actions/core-host-action-bindings.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/type-registry.h"
#include "fixture-paths.h"
#include "null-device-ports.h"
#include "targets/microbit-v2/abi/device-profile.h"
#include "targets/microbit-v2/abi/host-actions/host-action-bindings.h"
#include "targets/microbit-v2/abi/host-functions/host-func-bindings.h"
#include "targets/microbit-v2/abi/native-struct-bindings.h"
#include "targets/microbit-v2/abi/registered-struct-fields.h"
#include "targets/microbit-v2/abi/registered-structs.h"
#include "targets/microbit-v2/abi/type-atom-id.h"

#include <algorithm>
#include <array>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace wendoo;

namespace {

/** A wodal-minted `<fixture>.vm-footprint` golden: the TS lower-bound estimate. */
struct FootprintGolden {
  uint64_t imageBytes = 0;
  uint64_t startupTableBytes = 0;
  uint64_t rootFibers = 0;
};

std::vector<uint8_t> readBinaryFile(const std::string& path) {
  std::ifstream stream(path, std::ios::binary);
  REQUIRE_MESSAGE(stream.good(), "cannot open ", path);
  return std::vector<uint8_t>(std::istreambuf_iterator<char>(stream),
                              std::istreambuf_iterator<char>());
}

FootprintGolden readGolden(const std::string& path) {
  std::ifstream stream(path);
  REQUIRE_MESSAGE(stream.good(), "cannot open ", path);
  FootprintGolden golden;
  std::string key;
  uint64_t value = 0;
  int fields = 0;
  while (stream >> key >> value) {
    if (key == "imageBytes") {
      golden.imageBytes = value;
    } else if (key == "startupTableBytes") {
      golden.startupTableBytes = value;
    } else if (key == "rootFibers") {
      golden.rootFibers = value;
    } else {
      FAIL("unknown footprint field ", key, " in ", path);
    }
    fields++;
  }
  REQUIRE_MESSAGE(fields == 3, "malformed footprint golden ", path);
  return golden;
}

/** Fixture base paths (without extension) that carry a footprint golden. */
std::vector<std::string> footprintFixtures() {
  std::vector<std::string> bases;
  for (const auto& entry : std::filesystem::directory_iterator(test::kWodalFixturesDir)) {
    const std::string path = entry.path().string();
    const std::string suffix = ".vm-footprint";
    if (path.size() > suffix.size() &&
        path.compare(path.size() - suffix.size(), suffix.size(), suffix) == 0) {
      bases.push_back(path.substr(0, path.size() - suffix.size()));
    }
  }
  std::sort(bases.begin(), bases.end());
  return bases;
}

/**
 * Arena bytes after decoding `wire` and running the firmware's startup over
 * null device ports, wired as the micro:bit v2 firmware's main does.
 */
struct LoadMeasurement {
  size_t imageBytes = 0;
  size_t startupBytes = 0;
  bool startedUp = false;
};

LoadMeasurement measureLoad(const std::vector<uint8_t>& wire) {
  std::vector<uint8_t> storage(1u << 20);
  RegionArena arena(Span<uint8_t>(storage.data(), storage.size()));
  constexpr ProgramReaderOptions options{kMicroBitV2TypeAtomIdCount, kSharedTypeAtomIdCount};
  const Result<ProgramImage, LoadError> decoded =
      readProgramImage(ByteSpan(wire.data(), wire.size()), arena, options);
  REQUIRE(decoded.isOk());
  const ProgramImage& image = decoded.value();

  LoadMeasurement measured;
  measured.imageBytes = arena.bytesUsed();

  test::NullDevice device;
  DevicePorts& ports = device.ports;
  CoreHostActionEnv coreEnv;
  VmRng rng;
  MicroBitV2DisplayScrollEnv scrollEnv{&device.display, nullptr};
  MicroBitV2DrawImageEnv drawEnv{&device.display, nullptr, &image};
  MicroBitV2PlaySoundEnv playSoundEnv{&device.speaker, nullptr};
  MicroBitV2PlayToneEnv playToneEnv{&device.speaker, nullptr};
  MicroBitV2I2CWriteEnv i2cWriteEnv{&device.i2c, nullptr, &image};
  MicroBitV2I2CReadEnv i2cReadEnv{&device.i2c, nullptr, nullptr};
  MicroBitV2ButtonSensorEnv buttonEnv{&device.buttons, nullptr, nullptr};
  MicroBitV2RadioSendEnv radioSendEnv{&device.radio, nullptr};
  MicroBitV2RadioSensorEnv radioSensorEnv{&device.radio, nullptr, nullptr};
  MicroBitV2RadioEnv radioEnv{&device.radio, nullptr};
  MicroBitV2RadioReceiveEnv radioReceiveEnv{&device.radio, nullptr, nullptr, nullptr};
  auto coreBindings = makeCoreHostActionBindings(coreEnv);
  auto mbBindings = makeMicroBitV2HostActionBindings(ports, &scrollEnv, &buttonEnv, &drawEnv,
                                                     &radioSendEnv, &radioSensorEnv, &playSoundEnv);
  std::array<HostActionBinding, kCoreHostActionBindingCount + kMicroBitV2HostActionBindingCount>
      actions{};
  for (size_t i = 0; i < coreBindings.size(); i++) {
    actions[i] = coreBindings[i];
  }
  for (size_t i = 0; i < mbBindings.size(); i++) {
    actions[coreBindings.size() + i] = mbBindings[i];
  }
  auto hostFuncs =
      makeMicroBitV2HostFuncBindings(ports, &drawEnv, &i2cWriteEnv, &i2cReadEnv, &radioEnv,
                                     &radioReceiveEnv, &scrollEnv, &playSoundEnv, &playToneEnv);
  ManagedHeap heap(arena, &image);
  TypeRegistry types(image);
  auto nativeStructs = makeMicroBitV2NativeStructBindings(types);
  types.setNativeStructBindings({nativeStructs.data(), nativeStructs.size()});
  types.setRegisteredStructFields(
      {kMicroBitV2RegisteredStructFields.data(), kMicroBitV2RegisteredStructFields.size()});
  auto registeredStructs = makeMicroBitV2RegisteredStructSlotCounts();
  types.setRegisteredStructSlotCounts({registeredStructs.data(), registeredStructs.size()});
  ExecutionContext ctx;
  RuntimeSurface surface{&ctx, {actions.data(), actions.size()}, nullptr, &heap};
  surface.types = &types;
  surface.hostFunctions = {hostFuncs.data(), hostFuncs.size()};
  surface.rng = &rng;
  FiberScheduler scheduler(image, surface, arena, kMicroBitV2DeviceProfileCaps);
  BrainRuntime brain(image, scheduler, surface);
  coreEnv.brain = &brain;
  coreEnv.rng = &rng;
  coreEnv.heap = &heap;
  coreEnv.roots = &scheduler;
  coreEnv.program = &image;
  coreEnv.ruleLiveness = &scheduler;
  scrollEnv.heap = &heap;
  drawEnv.heap = &heap;
  playSoundEnv.heap = &heap;
  playToneEnv.heap = &heap;
  i2cWriteEnv.heap = &heap;
  i2cReadEnv.heap = &heap;
  i2cReadEnv.roots = &scheduler;
  buttonEnv.heap = &heap;
  buttonEnv.roots = &scheduler;
  radioSendEnv.heap = &heap;
  radioSensorEnv.heap = &heap;
  radioSensorEnv.roots = &scheduler;
  radioEnv.heap = &heap;
  radioReceiveEnv.heap = &heap;
  radioReceiveEnv.roots = &scheduler;
  radioReceiveEnv.types = &types;

  HostLoop hostLoop(brain, ports);
  measured.startedUp = hostLoop.startup().isOk();
  measured.startupBytes = arena.bytesUsed();
  return measured;
}

} // namespace

TEST_CASE("the wodal VM arena footprint never exceeds what loading and startup allocate") {
  const std::vector<std::string> fixtures = footprintFixtures();
  REQUIRE_FALSE(fixtures.empty());

  size_t startedUp = 0;
  for (const std::string& base : fixtures) {
    CAPTURE(base);
    const FootprintGolden golden = readGolden(base + ".vm-footprint");
    const LoadMeasurement measured = measureLoad(readBinaryFile(base + ".mcprogram.bin"));

    CHECK(golden.imageBytes <= measured.imageBytes);
    if (!measured.startedUp) {
      continue;
    }
    startedUp++;
    // The golden counts root fibers, not bytes, so the host's resting-fiber
    // cost applies here; the firmware build pins the device cost the TS uses.
    const uint64_t estimated =
        golden.imageBytes + golden.startupTableBytes + golden.rootFibers * kRestingFiberArenaBytes;
    CHECK(estimated <= measured.startupBytes);
  }
  CHECK(startedUp == fixtures.size());
}
