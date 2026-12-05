#include "doctest/doctest.h"

#include "codal/device-port.h"
#include "codal/fault-mode.h"
#include "codal/host-loop.h"
#include "core/codec/program-reader.h"
#include "core/runtime/brain-runtime.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/fiber-scheduler.h"
#include "core/runtime/load-error.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/value.h"
#include "core/runtime/vm.h"
#include "device-profile-caps.h"
#include "fixture-paths.h"
#include "null-device-ports.h"
#include "targets/microbit-v2/abi/type-atom-id.h"

#include <array>
#include <cstdint>
#include <fstream>
#include <string>
#include <vector>

using wendoo::BrainRuntime;
using wendoo::ByteSpan;
using wendoo::ErrorCode;
using wendoo::ExecutionContext;
using wendoo::FaultDomain;
using wendoo::FiberScheduler;
using wendoo::formatFaultCode;
using wendoo::HostLoop;
using wendoo::kFaultCodeSize;
using wendoo::kMicroBitV2TypeAtomIdCount;
using wendoo::LoadError;
using wendoo::ProgramImage;
using wendoo::ProgramReaderOptions;
using wendoo::RegionArena;
using wendoo::Result;
using wendoo::RuntimeSurface;
using wendoo::showFaultPass;
using wendoo::Span;
using wendoo::Value;
using wendoo::test::FixedClock;
using wendoo::test::NullAccelerometer;
using wendoo::test::NullButtons;
using wendoo::test::NullDisplay;
using wendoo::test::NullGpio;
using wendoo::test::NullI2C;
using wendoo::test::NullRadio;
using wendoo::test::NullSonar;
using wendoo::test::NullSpeaker;
using wendoo::test::NullThermometer;

namespace {

std::vector<uint8_t> readBinaryFile(const std::string& path) {
  std::ifstream stream(path, std::ios::binary);
  REQUIRE_MESSAGE(stream.good(), "cannot open ", path);
  return std::vector<uint8_t>(std::istreambuf_iterator<char>(stream),
                              std::istreambuf_iterator<char>());
}

/** Fault display stub recording the policy's calls without rendering. */
struct RecordingFaultDisplay : wendoo::FaultDisplayPort {
  int faceShown = 0;
  std::vector<std::string> scrolled;

  void showFaultFace() override { faceShown++; }
  void scrollFaultCode(const char* code) override { scrolled.push_back(code); }
};

std::string fixtureBase() {
  return std::string(wendoo::test::kWodalFixturesDir) + "/button-display";
}

} // namespace

TEST_CASE("formatFaultCode renders the stable domain-prefixed decimal code") {
  char buffer[kFaultCodeSize];

  formatFaultCode(buffer, FaultDomain::Load, 3);
  CHECK(std::string(buffer) == "L3");

  formatFaultCode(buffer, FaultDomain::Runtime, 5);
  CHECK(std::string(buffer) == "E5");

  formatFaultCode(buffer, FaultDomain::Load, 0);
  CHECK(std::string(buffer) == "L0");

  // The widest code the buffer must hold.
  formatFaultCode(buffer, FaultDomain::Runtime, 65535);
  CHECK(std::string(buffer) == "E65535");
}

TEST_CASE("a corrupted program faults at load and the policy drives the fault display") {
  std::vector<uint8_t> wire = readBinaryFile(fixtureBase() + ".mcprogram.bin");
  REQUIRE_FALSE(wire.empty());
  // Corrupt the leading magic so the reader rejects the image.
  wire[0] = static_cast<uint8_t>(wire[0] ^ 0xff);

  std::vector<uint8_t> arenaStorage(64 * 1024);
  RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
  constexpr ProgramReaderOptions options{kMicroBitV2TypeAtomIdCount};
  const Result<ProgramImage, LoadError> decoded =
      readProgramImage(ByteSpan(wire.data(), wire.size()), arena, options);
  REQUIRE_FALSE(decoded.isOk());
  CHECK(decoded.error() == LoadError::InvalidMagic);

  // The board-agnostic load-fault policy: format the stable code, then enter
  // the show-the-error loop (one pass exercised here; the firmware repeats it).
  RecordingFaultDisplay faultDisplay;
  char code[kFaultCodeSize];
  formatFaultCode(code, FaultDomain::Load, static_cast<uint16_t>(decoded.error()));
  showFaultPass(faultDisplay, code);

  CHECK(faultDisplay.faceShown == 1);
  REQUIRE(faultDisplay.scrolled.size() == 1);
  CHECK(faultDisplay.scrolled[0] == "L3");
}

TEST_CASE("the host loop latches fault mode when startup fails") {
  const std::vector<uint8_t> wire = readBinaryFile(fixtureBase() + ".mcprogram.bin");
  // One carve-on-demand arena holds the image and backs the scheduler.
  std::vector<uint8_t> arenaStorage(64 * 1024);
  RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
  constexpr ProgramReaderOptions options{kMicroBitV2TypeAtomIdCount};
  const Result<ProgramImage, LoadError> decoded =
      readProgramImage(ByteSpan(wire.data(), wire.size()), arena, options);
  REQUIRE(decoded.isOk());
  const ProgramImage& image = decoded.value();

  // A surface with no execution context: BrainRuntime::startup faults
  // HostError before activating the page.
  RuntimeSurface surface{nullptr, {}, nullptr};
  FiberScheduler scheduler(image, surface, arena, wendoo::test::kDeviceProfileCaps);
  BrainRuntime brain(image, scheduler, surface);

  NullDisplay display;
  NullButtons buttons;
  RecordingFaultDisplay faultDisplay;
  FixedClock clock;
  NullAccelerometer accelerometer;
  NullThermometer thermometer;
  NullI2C i2c;
  NullGpio gpio;
  NullSonar sonar;
  NullRadio radio;
  NullSpeaker speaker;
  wendoo::DevicePorts ports{&display, &buttons, &faultDisplay, &clock,   &accelerometer, &i2c,
                            &gpio,    &sonar,   &radio,        &speaker, &thermometer};

  HostLoop hostLoop(brain, ports);
  const wendoo::Status status = hostLoop.startup();
  CHECK_FALSE(status.isOk());
  REQUIRE(hostLoop.faulted());
  CHECK(hostLoop.faultCode() == ErrorCode::HostError);

  // A faulted loop stops ticking the brain and renders the fault display each
  // tick instead, scrolling the runtime-domain code.
  hostLoop.tick();
  CHECK(faultDisplay.faceShown == 1);
  REQUIRE(faultDisplay.scrolled.size() == 1);
  CHECK(faultDisplay.scrolled[0] == "E3");

  hostLoop.tick();
  CHECK(faultDisplay.faceShown == 2);
}
