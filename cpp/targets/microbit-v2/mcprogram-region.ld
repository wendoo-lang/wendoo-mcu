/* Reserve the on-flash .mcprogram region for the micro:bit v2.
 *
 * Defines no SECTIONS, so it supplements the CODAL nRF52833 linker script
 * without changing the firmware layout: it names the region bounds for the
 * boot path (cpp/codal/on-flash-region.h) and the build's metadata emitter.
 *
 * The firmware is built without the SoftDevice (codal.json DEVICE_BLE = 0), so
 * it is linked from address 0 with no MBR, SoftDevice, or bootloader.
 *
 * Start is the firmware's flash end (the LMA end of .data, loaded after the
 * FLASH-resident sections at __etext) rounded up to a 4 KiB erase page, so the
 * region begins on a page boundary right after the firmware. End is fixed at
 * 0x7E000, the first of the two pages CODAL writes at runtime in a
 * SoftDevice-less build: its flash scratch page (0x7E000) and key-value
 * storage page (0x7F000). The region holds no firmware bytes, so an
 * un-patched device reads 0xff there.
 *
 * The ASSERT fails the link when firmware growth would shrink the region below
 * 64 KiB, the minimum flash budget kept for user programs.
 */

PROVIDE(__mcprogram_region_start = ALIGN(__etext + SIZEOF(.data), 0x1000));
PROVIDE(__mcprogram_region_end   = 0x0007E000);

ASSERT(__mcprogram_region_start + 0x10000 <= __mcprogram_region_end,
       "wendoo: firmware image leaves less than the 64 KiB minimum for the .mcprogram region");
