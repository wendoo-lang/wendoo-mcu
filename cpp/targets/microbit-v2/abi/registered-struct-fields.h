#pragma once

#include <array>
#include <cstdint>

#include "codal/shared-type-atom-id.h"
#include "core/runtime/context-struct-fields.h"
#include "core/runtime/core-type-atom-id.h"
#include "core/runtime/type-registry.h"
#include "targets/microbit-v2/abi/host-functions/audio-play-sound.h"
#include "targets/microbit-v2/abi/host-functions/audio-play-tone.h"
#include "targets/microbit-v2/abi/host-functions/display-draw-image.h"
#include "targets/microbit-v2/abi/host-functions/display-scroll-text.h"
#include "targets/microbit-v2/abi/host-functions/radio.h"
#include "targets/microbit-v2/abi/microbit-field.h"
#include "targets/microbit-v2/abi/sound-emoji.h"
#include "targets/microbit-v2/abi/type-atom-id.h"

namespace wendoo
{

// The field lists below mirror the struct types registered in
// packages/wodal/src/targets/microbit-v2/wendoo/module.ts.

/** The field this profile adds to the core `Context` struct. */
inline constexpr std::array<RegisteredStructField, 1> kMicroBitContextStructFields{{
    {"microbit", CONTEXT_MICROBIT_FIELD_ID},
}};

/** Fields of the `MicroBit` device struct. */
inline constexpr std::array<RegisteredStructField, kMicroBitFieldCount> kMicroBitStructFields{{
    {"display", static_cast<uint32_t>(MicroBitField::Display)},
    {"buttonA", static_cast<uint32_t>(MicroBitField::ButtonA)},
    {"buttonB", static_cast<uint32_t>(MicroBitField::ButtonB)},
    {"logo", static_cast<uint32_t>(MicroBitField::Logo)},
    {"accelerometer", static_cast<uint32_t>(MicroBitField::Accelerometer)},
    {"i2c", static_cast<uint32_t>(MicroBitField::I2C)},
    {"gpio", static_cast<uint32_t>(MicroBitField::GPIO)},
    {"sonar", static_cast<uint32_t>(MicroBitField::Sonar)},
    {"radio", static_cast<uint32_t>(MicroBitField::Radio)},
    {"audio", static_cast<uint32_t>(MicroBitField::Audio)},
    {"thermometer", static_cast<uint32_t>(MicroBitField::Thermometer)},
}};

/** Fields of the `RadioPacket` value struct. */
inline constexpr std::array<RegisteredStructField, kRadioPacketSlotCount> kRadioPacketStructFields{{
    {"seq", static_cast<uint32_t>(RadioPacketField::Seq)},
    {"type", static_cast<uint32_t>(RadioPacketField::Type)},
    {"value", static_cast<uint32_t>(RadioPacketField::Value)},
    {"name", static_cast<uint32_t>(RadioPacketField::Name)},
    {"text", static_cast<uint32_t>(RadioPacketField::Text)},
    {"buffer", static_cast<uint32_t>(RadioPacketField::Buffer)},
    {"rssi", static_cast<uint32_t>(RadioPacketField::Rssi)},
    {"serial", static_cast<uint32_t>(RadioPacketField::Serial)},
    {"time", static_cast<uint32_t>(RadioPacketField::Time)},
}};

/** Fields of the `SoundEmoji` value struct. */
inline constexpr std::array<RegisteredStructField, 1> kSoundEmojiStructFields{{
    {"name", kSoundEmojiNameFieldId},
}};

/** Fields of the `PlaySoundOptions` value struct. */
inline constexpr std::array<RegisteredStructField, 2> kPlaySoundOptionsStructFields{{
    {"immediately", kPlaySoundOptionsImmediatelyField},
    {"inBackground", kPlaySoundOptionsInBackgroundField},
}};

/** Fields of the `PlayToneOptions` value struct. */
inline constexpr std::array<RegisteredStructField, 5> kPlayToneOptionsStructFields{{
    {"duration", kPlayToneOptionsDurationField},
    {"volume", kPlayToneOptionsVolumeField},
    {"waveform", kPlayToneOptionsWaveformField},
    {"immediately", kPlayToneOptionsImmediatelyField},
    {"inBackground", kPlayToneOptionsInBackgroundField},
}};

/** Fields of the `DrawImageOptions` value struct. */
inline constexpr std::array<RegisteredStructField, 3> kDrawImageOptionsStructFields{{
    {"duration", kDrawImageOptionsDurationField},
    {"immediately", kDrawImageOptionsImmediatelyField},
    {"inBackground", kDrawImageOptionsInBackgroundField},
}};

/** Fields of the `ScrollTextOptions` value struct. */
inline constexpr std::array<RegisteredStructField, 2> kScrollTextOptionsStructFields{{
    {"immediately", kScrollTextOptionsImmediatelyField},
    {"inBackground", kScrollTextOptionsInBackgroundField},
}};

/**
 * Fields of every struct type a microbit-v2 program can hold a host-registered
 * value of: the core context types, the shared `Image`, and the profile's own
 * types. Installed on a {@link TypeRegistry} so `GET_FIELD` and `SET_FIELD`
 * resolve a field name on a value of one of them.
 */
inline constexpr std::array<RegisteredStructFields, 23> kMicroBitV2RegisteredStructFields{{
    {static_cast<uint32_t>(CoreTypeAtomId::BrainContext), {}},
    {static_cast<uint32_t>(CoreTypeAtomId::EngineContext), {}},
    {static_cast<uint32_t>(CoreTypeAtomId::RuleContext), {}},
    {static_cast<uint32_t>(CoreTypeAtomId::Context),
     {kContextStructFields.data(), kContextStructFields.size()}},
    {static_cast<uint32_t>(CoreTypeAtomId::Context),
     {kMicroBitContextStructFields.data(), kMicroBitContextStructFields.size()}},
    {static_cast<uint32_t>(SharedTypeAtomId::Image),
     {kSharedImageStructFields.data(), kSharedImageStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::MicroBitDisplay), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::Button), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::TouchButton), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::MicroBit),
     {kMicroBitStructFields.data(), kMicroBitStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::Accelerometer), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::I2C), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::GPIO), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::Sonar), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::Radio), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::RadioPacket),
     {kRadioPacketStructFields.data(), kRadioPacketStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::SoundEmoji),
     {kSoundEmojiStructFields.data(), kSoundEmojiStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::MicroBitAudio), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::MicroBitThermometer), {}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::PlaySoundOptions),
     {kPlaySoundOptionsStructFields.data(), kPlaySoundOptionsStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::DrawImageOptions),
     {kDrawImageOptionsStructFields.data(), kDrawImageOptionsStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::ScrollTextOptions),
     {kScrollTextOptionsStructFields.data(), kScrollTextOptionsStructFields.size()}},
    {static_cast<uint32_t>(MicroBitV2TypeAtomId::PlayToneOptions),
     {kPlayToneOptionsStructFields.data(), kPlayToneOptionsStructFields.size()}},
}};

} // namespace wendoo
