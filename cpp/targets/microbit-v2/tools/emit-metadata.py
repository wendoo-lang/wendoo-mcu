#!/usr/bin/env python3
# Emit the build->patcher firmware metadata next to the firmware hex: the region
# offset and size read from the linked ELF's region symbols (placed by
# mcprogram-region.ld), the VM arena size read from the size of the arena's
# backing array (g_vmRegion in source/main.cpp), plus the on-flash magic and
# format version. The magic
# and version mirror the on-flash header (cpp/codal/on-flash-region.h) and the
# wodal schema (firmware-metadata.ts); keep them aligned.
#
# Run from this directory after build.py (the Dockerfile does both):
#   python3 tools/emit-metadata.py

import json
import pathlib
import re
import subprocess

TARGET_DIR = pathlib.Path(__file__).resolve().parents[1]
ELF = TARGET_DIR / "build" / "MICROBIT"
OUT = TARGET_DIR / "MICROBIT.metadata.json"

SCHEMA_VERSION = 1
ON_FLASH_FORMAT_VERSION = 1
REGION_MAGIC_HEX = "4d434652"  # "MCFR" in on-flash byte order


def symbol_address(nm_output: str, name: str) -> int:
    for line in nm_output.splitlines():
        match = re.match(r"^([0-9a-fA-F]+)\s+\S\s+(\S+)$", line)
        if match and match.group(2) == name:
            return int(match.group(1), 16)
    raise SystemExit(f"region symbol not found in {ELF}: {name}")


def symbol_size(sized_nm_output: str, name: str) -> int:
    for line in sized_nm_output.splitlines():
        match = re.match(r"^[0-9a-fA-F]+\s+([0-9a-fA-F]+)\s+\S\s+(.+)$", line)
        if match and match.group(2) == name:
            return int(match.group(1), 16)
    raise SystemExit(f"sized symbol not found in {ELF}: {name}")


def main() -> None:
    if not ELF.exists():
        raise SystemExit(f"firmware ELF not found: {ELF} (run build.py first)")
    nm_output = subprocess.check_output(["arm-none-eabi-nm", str(ELF)], text=True)
    start = symbol_address(nm_output, "__mcprogram_region_start")
    end = symbol_address(nm_output, "__mcprogram_region_end")
    sized_nm_output = subprocess.check_output(["arm-none-eabi-nm", "-S", "-C", str(ELF)], text=True)
    vm_arena_bytes = symbol_size(sized_nm_output, "(anonymous namespace)::g_vmRegion")

    metadata = {
        "schemaVersion": SCHEMA_VERSION,
        "regionOffset": start,
        "regionSize": end - start,
        "regionMagic": REGION_MAGIC_HEX,
        "onFlashFormatVersion": ON_FLASH_FORMAT_VERSION,
        "vmArenaBytes": vm_arena_bytes,
    }
    OUT.write_text(json.dumps(metadata, indent=2) + "\n")
    print(f"wrote {OUT}: region {start:#x} +{end - start} bytes, VM arena {vm_arena_bytes} bytes")


if __name__ == "__main__":
    main()
