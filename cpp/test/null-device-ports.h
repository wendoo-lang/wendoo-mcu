#pragma once

#include "codal/device-port.h"
#include "core/runtime/handle-table.h"
#include "core/runtime/value.h"

#include <cstdint>

namespace wendoo {
namespace test {

/** No-op display: draws nothing and reads a mid-range light level. */
struct NullDisplay : wendoo::PixelDisplayPort {
  void setPixel(int16_t, int16_t, uint8_t) override {}
  void scrollText(const uint8_t*, uint32_t, uint32_t, wendoo::mc_number_t,
                  wendoo::AsyncHandle) override {}
  void drawFrames(wendoo::DrawFrameSource&, uint32_t, wendoo::mc_number_t,
                  wendoo::AsyncHandle) override {}
  void preempt() override {}
  bool isBusy() override { return false; }
  void clear() override {}
  int getLightLevel() override { return 128; }
};

/** No-op buttons: never pressed. */
struct NullButtons : wendoo::ButtonInputPort {
  bool isPressed(uint8_t) override { return false; }
};

/** No-op accelerometer: at rest, no gesture. */
struct NullAccelerometer : wendoo::AccelerometerInputPort {
  uint16_t getGesture() override { return 0; }
  int32_t getX() override { return 0; }
  int32_t getY() override { return 0; }
  int32_t getZ() override { return 0; }
  int32_t getPitch() override { return 0; }
  int32_t getRoll() override { return 0; }
  wendoo::mc_number_t getPitchRadians() override { return 0; }
  wendoo::mc_number_t getRollRadians() override { return 0; }
};

/** No-op thermometer: rests at the sim model's default reading. */
struct NullThermometer : wendoo::ThermometerInputPort {
  int32_t getTemperature() override { return 21; }
};

struct NullI2C : wendoo::I2CPort {
  int write(uint16_t, const uint8_t*, int) override { return 0; }
  int read(uint16_t, uint8_t*, int) override { return 0; }
};

struct NullGpio : wendoo::GPIOPort {
  int digitalRead(int) override { return 0; }
  int digitalWrite(int, int) override { return 0; }
  int setPull(int, int) override { return 0; }
  int setServo(int, int) override { return 0; }
  int analogRead(int) override { return 0; }
};

struct NullSonar : wendoo::SonarPort {
  int distance(int, int) override { return 0; }
};

/** Radio port that drops sends and never receives. */
struct NullRadio : wendoo::RadioPort {
  wendoo::RadioPacketView empty{};
  void send(const wendoo::RadioSendView&) override {}
  uint8_t group() override { return 0; }
  void setGroup(int) override {}
  void setTransmitPower(int) override {}
  void setFrequencyBand(int) override {}
  uint32_t ringSize() override { return 0; }
  const wendoo::RadioPacketView& ringAt(uint32_t) override { return empty; }
  int headSequence() override { return 0; }
};

/** Speaker port that resolves every play at once and never leases. */
struct NullSpeaker : wendoo::SpeakerPort {
  void playSoundEmoji(const uint8_t*, uint32_t, wendoo::mc_number_t,
                      wendoo::AsyncHandle handle) override {
    handle.resolve(wendoo::kVoidValue);
  }
  void playTone(const wendoo::SpeakerToneCommand&, wendoo::mc_number_t,
                wendoo::AsyncHandle handle) override {
    handle.resolve(wendoo::kVoidValue);
  }
  void preempt() override {}
};

/** Clock returning a fixed reading. */
struct FixedClock : wendoo::MonotonicClockPort {
  uint32_t now = 0;
  uint32_t uptimeMillis() override { return now; }
};

/** No-op fault display. */
struct NullFaultDisplay : wendoo::FaultDisplayPort {
  void showFaultFace() override {}
  void scrollFaultCode(const char*) override {}
};

/** A full set of no-op device ports, aggregated as {@link wendoo::DevicePorts}. */
struct NullDevice {
  NullDisplay display;
  NullButtons buttons;
  NullFaultDisplay faultDisplay;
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
};

} // namespace test
} // namespace wendoo
