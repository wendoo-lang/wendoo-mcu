const sensor = (key: string): string => `tile.sensor->${key}`;
const actuator = (key: string): string => `tile.actuator->${key}`;
const modifier = (key: string): string => `tile.modifier->microbit-v2.${key}`;
const image = (name: string): string => `tile.literal->struct:<Image>->${name}`;
const sound = (name: string): string => `tile.literal->struct:<SoundEmoji>->${name}`;

/** The ids of the tiles the starting brains and the expectations name. */
export const tile = {
  buttonA: sensor("microbit-v2.button-a"),
  buttonB: sensor("microbit-v2.button-b"),
  gesture: sensor("microbit-v2.gesture"),
  lightLevel: sensor("microbit-v2.light-level"),
  temperature: sensor("microbit-v2.temperature"),
  receiveNumber: sensor("microbit-v2.radio-receive-number"),
  receiveText: sensor("microbit-v2.radio-receive-string"),
  receiveBytes: sensor("microbit-v2.radio-receive-buffer"),
  pageStarts: sensor("on-page-entered"),
  random: sensor("random"),
  displayText: actuator("microbit-v2.display-scroll"),
  drawImage: actuator("microbit-v2.draw-image"),
  clearDisplay: actuator("microbit-v2.display-clear"),
  setPixel: actuator("microbit-v2.display-set-pixel"),
  playSound: actuator("microbit-v2.play-sound"),
  beep: actuator("microbit-v2.play-tone"),
  radioSend: actuator("microbit-v2.radio-send"),
  goToPage: actuator("switch-page"),
  pressed: modifier("pressed"),
  shake: modifier("shake"),
  tiltLeft: modifier("tilt-left"),
  once: "tile.shaper->once",
  duration: "tile.parameter->microbit-v2.duration",
  happy: image("happy"),
  sad: image("sad"),
  heart: image("heart"),
  hello: sound("hello"),
  lessThan: "tile.op->lt",
  atLeast: "tile.op->ge",
} as const;
