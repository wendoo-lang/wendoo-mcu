#include "core/runtime/binary32-parse.h"

#include <cstring>

namespace wendoo {
namespace binary32 {

namespace {

// IEEE binary64 layout constants used while building the intermediate double.
constexpr int kDoubleMantissaBits = 52;
constexpr int kDoubleExponentBias = 1023;
constexpr int kDoubleSignificandBits = 53;
constexpr int kDoubleMinNormalExp = -1022;
constexpr uint64_t kDoubleImplicitBit = uint64_t(1) << 52;
constexpr uint64_t kDoubleMantissaMask = kDoubleImplicitBit - 1;

// IEEE binary32 layout constants used while rounding the double to a float.
constexpr int kFloatMantissaBits = 23;
constexpr int kFloatExponentBias = 127;
constexpr int kFloatMaxBiasedExp = 0xFF;
constexpr int kFloatMinNormalExp = -126;

constexpr uint32_t kFloatQuietNaNBits = 0x7FC00000u;

// Leading significant decimal digits captured exactly. Between kMinMagnitude
// and kMaxMagnitude a binary64 rounding boundary has at most 164 significant
// digits, so the captured digits plus a flag for a dropped nonzero digit place
// any decimal value on the correct side of every boundary.
constexpr int kMaxSignificantDigits = 200;

// Decimal orders of magnitude resolved by big-integer arithmetic. A value of
// order m lies in [10^(m-1), 10^m): above the maximum it is at least 10^40,
// which rounds to infinity; below the minimum it is less than 10^-47, which
// rounds to zero.
constexpr int kMaxMagnitude = 40;
constexpr int kMinMagnitude = -46;

// Bit length bound of the largest big integer the conversion forms: the
// denominator 10^(kMaxSignificantDigits - kMinMagnitude), at under 10/3 bits
// per decimal order, or the numerator or remainder aligned to it with up to
// kDoubleSignificandBits further bits.
constexpr int kMaxBigIntBits =
    (kMaxSignificantDigits - kMinMagnitude) * 10 / 3 + 1 + kDoubleSignificandBits;

// A nonnegative big integer stored as base-2^32 limbs, least significant first.
// Holds kMaxBigIntBits, plus the limb `shiftLeft` spills into and one spare.
struct BigInt {
  static constexpr int kMaxLimbs = (kMaxBigIntBits + 31) / 32 + 2;
  uint32_t limbs[kMaxLimbs];
  int count;

  void setZero() { count = 0; }

  bool isZero() const { return count == 0; }

  void setU32(uint32_t v) {
    if (v == 0) {
      count = 0;
    } else {
      limbs[0] = v;
      count = 1;
    }
  }

  void trim() {
    while (count > 0 && limbs[count - 1] == 0) {
      count--;
    }
  }

  // Multiply in place by a small value, adding `add` into the low limb.
  void mulAddSmall(uint32_t mul, uint32_t add) {
    uint64_t carry = add;
    for (int i = 0; i < count; i++) {
      uint64_t product = uint64_t(limbs[i]) * mul + carry;
      limbs[i] = uint32_t(product);
      carry = product >> 32;
    }
    while (carry != 0 && count < kMaxLimbs) {
      limbs[count++] = uint32_t(carry);
      carry >>= 32;
    }
  }

  // Shift left by `bits` (any nonnegative amount).
  void shiftLeft(int bits) {
    if (isZero() || bits == 0) {
      return;
    }
    int limbShift = bits >> 5;
    int bitShift = bits & 31;
    if (bitShift == 0) {
      for (int i = count - 1; i >= 0; i--) {
        limbs[i + limbShift] = limbs[i];
      }
    } else {
      int newCount = count + limbShift + 1;
      if (newCount > kMaxLimbs) {
        newCount = kMaxLimbs;
      }
      for (int i = count; i < newCount; i++) {
        limbs[i] = 0;
      }
      for (int i = count - 1; i >= 0; i--) {
        uint64_t v = uint64_t(limbs[i]) << bitShift;
        int hi = i + limbShift + 1;
        int lo = i + limbShift;
        if (hi < kMaxLimbs) {
          limbs[hi] |= uint32_t(v >> 32);
        }
        if (lo < kMaxLimbs) {
          limbs[lo] = uint32_t(v);
        }
      }
    }
    for (int i = 0; i < limbShift; i++) {
      limbs[i] = 0;
    }
    count += limbShift + (bitShift == 0 ? 0 : 1);
    if (count > kMaxLimbs) {
      count = kMaxLimbs;
    }
    trim();
  }

  // Number of significant bits (0 for a zero value).
  int bitLength() const {
    if (count == 0) {
      return 0;
    }
    uint32_t top = limbs[count - 1];
    int bits = (count - 1) * 32;
    while (top != 0) {
      bits++;
      top >>= 1;
    }
    return bits;
  }

  // Compare against another big integer: -1 if less, 0 if equal, 1 if greater.
  int compare(const BigInt& other) const {
    if (count != other.count) {
      return count < other.count ? -1 : 1;
    }
    for (int i = count - 1; i >= 0; i--) {
      if (limbs[i] != other.limbs[i]) {
        return limbs[i] < other.limbs[i] ? -1 : 1;
      }
    }
    return 0;
  }
};

// Multiply 10^exp into `value` for a nonnegative exp by chunking the power of
// ten into pieces that fit in a single 32-bit limb.
void mulPow10(BigInt& value, int exp) {
  static const uint32_t kPow10[] = {1u,      10u,      100u,      1000u,      10000u,
                                    100000u, 1000000u, 10000000u, 100000000u, 1000000000u};
  while (exp >= 9) {
    value.mulAddSmall(1000000000u, 0);
    exp -= 9;
  }
  if (exp > 0) {
    value.mulAddSmall(kPow10[exp], 0);
  }
}

// One step of restoring long division: bring `nextBit` down into `remainder`,
// subtract `den` if it fits, and return the resulting quotient bit. `remainder`
// is less than `den` before and after.
uint32_t divideStep(BigInt& remainder, const BigInt& den, uint32_t nextBit) {
  if (remainder.isZero()) {
    remainder.setU32(nextBit);
  } else {
    remainder.shiftLeft(1);
    remainder.limbs[0] |= nextBit;
  }
  if (remainder.compare(den) < 0) {
    return 0;
  }
  uint64_t borrow = 0;
  for (int i = 0; i < remainder.count; i++) {
    uint64_t d = (i < den.count) ? den.limbs[i] : 0;
    uint64_t cur = uint64_t(remainder.limbs[i]) - d - borrow;
    remainder.limbs[i] = uint32_t(cur);
    borrow = (cur >> 63) & 1u;
  }
  remainder.trim();
  return 1;
}

// Divide `num` by `den` (den != 0) one bit at a time, returning the quotient,
// which must fit in 64 bits, and setting `remainder`.
uint64_t divMod(const BigInt& num, const BigInt& den, BigInt& remainder) {
  uint64_t quotient = 0;
  remainder.setZero();
  for (int bit = num.bitLength() - 1; bit >= 0; bit--) {
    uint32_t numBit = (num.limbs[bit >> 5] >> (bit & 31)) & 1u;
    quotient = (quotient << 1) | divideStep(remainder, den, numBit);
  }
  return quotient;
}

// Assemble a binary64 from a sign, a normalized-or-subnormal 53-bit significand,
// and an unbiased exponent (the exponent of the most significant significand
// bit). The significand and exponent describe value = significand * 2^(exp-52)
// already rounded to 53 significant bits. Handles overflow and the subnormal
// range. Returns the binary64 bit pattern.
uint64_t assembleDouble(bool negative, uint64_t significand, int exponent) {
  uint64_t signBit = negative ? (uint64_t(1) << 63) : 0;
  if (significand == 0) {
    return signBit;
  }
  // Rounding may have carried the significand up to 2^53; renormalize.
  if (significand >> kDoubleSignificandBits) {
    significand >>= 1;
    exponent++;
  }
  int biased = exponent + kDoubleExponentBias;
  if (biased >= 0x7FF) {
    return signBit | (uint64_t(0x7FF) << kDoubleMantissaBits);
  }
  if (biased <= 0) {
    return signBit | (significand & kDoubleMantissaMask) |
           (uint64_t(biased > 0 ? biased : 0) << kDoubleMantissaBits);
  }
  return signBit | (uint64_t(biased) << kDoubleMantissaBits) | (significand & kDoubleMantissaMask);
}

// Convert the decimal value num * 10^decimalExp to the binary64 bit pattern,
// correctly rounded to nearest, ties to even. `num` is nonzero and is
// overwritten; the value's decimal order of magnitude must lie in
// [kMinMagnitude, kMaxMagnitude], where every binary64 is normal.
// `droppedNonzero` marks a true value above the given one by less than one unit
// of the last captured digit.
uint64_t decimalToDouble(bool negative, BigInt& num, int decimalExp, bool droppedNonzero) {
  uint64_t signBit = negative ? (uint64_t(1) << 63) : 0;

  // Form numerator / denominator so the value is num / den.
  BigInt den;
  den.setU32(1);
  if (decimalExp >= 0) {
    mulPow10(num, decimalExp);
  } else {
    mulPow10(den, -decimalExp);
  }

  // Exponent of the value's most significant binary bit, estimated from bit
  // lengths: exact or one too high.
  int msbExp = num.bitLength() - den.bitLength();

  // Scale numerator/denominator by a power of two so the integer quotient holds
  // the significand bits: quotientExp is the binary exponent of the quotient's
  // least significant bit, value == quotient * 2^quotientExp + frac.
  int quotientExp = msbExp - (kDoubleSignificandBits - 1);
  if (quotientExp <= 0) {
    num.shiftLeft(-quotientExp);
  } else {
    den.shiftLeft(quotientExp);
  }

  BigInt remainder;
  uint64_t q = divMod(num, den, remainder);

  // An estimate one too high leaves the quotient one bit short; divide one bit
  // further.
  if ((q & kDoubleImplicitBit) == 0) {
    q = (q << 1) | divideStep(remainder, den, 0);
    quotientExp--;
  }

  // Round to nearest, ties to even, using the exact fraction (remainder / den)
  // below the least significant kept bit. A dropped nonzero digit puts the true
  // fraction strictly above it, so a computed exact half rounds up.
  remainder.shiftLeft(1);
  int cmp = remainder.compare(den);
  bool roundUp = cmp > 0 || (cmp == 0 && (droppedNonzero || (q & 1u) != 0));
  if (roundUp) {
    q++;
  }

  if (q == 0) {
    return signBit;
  }

  // q is the significand and quotientExp the binary exponent of its low bit. The
  // unbiased exponent of the leading bit places the value for assembleDouble. A
  // rounding carry that grows q by a bit is absorbed by recomputing from q.
  int qbits = 0;
  for (uint64_t t = q; t != 0; t >>= 1) {
    qbits++;
  }
  int leadingExp = quotientExp + (qbits - 1);

  int shiftToTop = (kDoubleSignificandBits - 1) - (qbits - 1);
  uint64_t significand = (shiftToTop >= 0) ? (q << shiftToTop) : (q >> (-shiftToTop));

  return assembleDouble(negative, significand, leadingExp) | signBit;
}

// Round an IEEE binary64 bit pattern to the nearest IEEE binary32 bit pattern,
// round to nearest, ties to even. Reproduces JavaScript Math.fround.
uint32_t doubleBitsToFloatBits(uint64_t db) {
  uint32_t signBit = uint32_t(db >> 63) << 31;
  int exp64 = int((db >> kDoubleMantissaBits) & 0x7FF);
  uint64_t mant64 = db & kDoubleMantissaMask;

  if (exp64 == 0x7FF) {
    if (mant64 != 0) {
      return kFloatQuietNaNBits | signBit;
    }
    return signBit | (uint32_t(kFloatMaxBiasedExp) << kFloatMantissaBits);
  }

  // Build the full 53-bit significand and its unbiased exponent.
  uint64_t significand;
  int unbiasedExp;
  if (exp64 == 0) {
    if (mant64 == 0) {
      return signBit;
    }
    significand = mant64;
    unbiasedExp = kDoubleMinNormalExp;
    // Normalize: bring leading bit up to position 52.
    while ((significand & kDoubleImplicitBit) == 0) {
      significand <<= 1;
      unbiasedExp--;
    }
  } else {
    significand = mant64 | kDoubleImplicitBit;
    unbiasedExp = exp64 - kDoubleExponentBias;
  }

  // value = significand * 2^(unbiasedExp - 52), with significand in [2^52,2^53).
  // Target binary32: 24 significant bits. Determine the float exponent and the
  // number of low bits to drop (with round/sticky), handling subnormals.
  // Float normal range exponents: [-126, 127].
  if (unbiasedExp > kFloatExponentBias) {
    return signBit | (uint32_t(kFloatMaxBiasedExp) << kFloatMantissaBits);
  }

  int dropBits;
  int biased32;
  if (unbiasedExp < kFloatMinNormalExp) {
    // Subnormal float: significand scaled to exponent -126, drop more bits.
    dropBits =
        (kDoubleSignificandBits - 1) - kFloatMantissaBits + (kFloatMinNormalExp - unbiasedExp);
    biased32 = 0;
  } else {
    dropBits = (kDoubleSignificandBits - 1) - kFloatMantissaBits;
    biased32 = unbiasedExp + kFloatExponentBias;
  }

  if (dropBits >= 64) {
    // Far below the smallest subnormal: rounds to signed zero (the value is
    // less than half the smallest subnormal) or to the smallest subnormal.
    // With dropBits >= 64 the result mantissa is 0 and round bit is 0.
    return signBit;
  }

  uint64_t kept = significand >> dropBits;
  uint64_t roundBit = (significand >> (dropBits - 1)) & 1u;
  uint64_t stickyMask = (dropBits >= 1) ? ((uint64_t(1) << (dropBits - 1)) - 1) : 0;
  uint64_t sticky = (significand & stickyMask) != 0 ? 1 : 0;

  if (roundBit && (sticky || (kept & 1u))) {
    kept++;
  }

  // After rounding, kept holds the 24-bit (normal) or up-to-24-bit (subnormal)
  // significand including the implicit bit for normals.
  if (biased32 == 0) {
    // Subnormal: a carry into the implicit-bit position promotes to normal.
    if (kept & (uint64_t(1) << kFloatMantissaBits)) {
      // kept reached 2^23: this is the smallest normal.
      return signBit | (uint32_t(1) << kFloatMantissaBits) |
             uint32_t(kept & ((uint32_t(1) << kFloatMantissaBits) - 1));
    }
    return signBit | uint32_t(kept & ((uint32_t(1) << kFloatMantissaBits) - 1));
  }

  // Normal path: kept is in [2^23, 2^24] before/after rounding carry.
  if (kept & (uint64_t(1) << (kFloatMantissaBits + 1))) {
    // Rounding carried into bit 24: increment exponent, mantissa back to 0.
    kept >>= 1;
    biased32++;
  }
  if (biased32 >= kFloatMaxBiasedExp) {
    return signBit | (uint32_t(kFloatMaxBiasedExp) << kFloatMantissaBits);
  }
  return signBit | (uint32_t(biased32) << kFloatMantissaBits) |
         uint32_t(kept & ((uint32_t(1) << kFloatMantissaBits) - 1));
}

bool isAsciiWhitespace(char c) {
  return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\v' || c == '\f';
}

bool isDigit(char c) { return c >= '0' && c <= '9'; }

float bitsToFloat(uint32_t bits) {
  float f;
  std::memcpy(&f, &bits, sizeof(f));
  return f;
}

float floatFromDoubleBits(uint64_t db) { return bitsToFloat(doubleBitsToFloatBits(db)); }

} // namespace

float parseNumber(const char* bytes, uint32_t length) {
  uint32_t i = 0;

  while (i < length && isAsciiWhitespace(bytes[i])) {
    i++;
  }

  bool negative = false;
  if (i < length && (bytes[i] == '+' || bytes[i] == '-')) {
    negative = (bytes[i] == '-');
    i++;
  }

  // "Infinity" literal (case sensitive, exact).
  static const char kInfinity[] = "Infinity";
  if (i + 8 <= length && std::memcmp(bytes + i, kInfinity, 8) == 0) {
    uint32_t signBit = negative ? (uint32_t(1) << 31) : 0;
    return bitsToFloat(signBit | (uint32_t(kFloatMaxBiasedExp) << kFloatMantissaBits));
  }

  // Decimal mantissa: integer part, optional fraction part, optional exponent.
  BigInt digits;
  digits.setZero();
  int fractionDigits = 0;
  bool sawDigit = false;
  // The big integer captures the leading significant digits. Zeros before the
  // first nonzero digit only move the decimal exponent; positions beyond the
  // captured window are tracked as a magnitude shift (for integer-part digits)
  // plus a sticky flag (any dropped nonzero digit).
  int extraIntegerDigits = 0;
  bool droppedNonzero = false;
  int capturedDigits = 0;

  // Integer part.
  while (i < length && isDigit(bytes[i])) {
    sawDigit = true;
    int d = bytes[i] - '0';
    if (d == 0 && digits.isZero()) {
      // Leading zero: not significant.
    } else if (capturedDigits < kMaxSignificantDigits) {
      digits.mulAddSmall(10, uint32_t(d));
      capturedDigits++;
    } else {
      extraIntegerDigits++;
      if (d != 0) {
        droppedNonzero = true;
      }
    }
    i++;
  }

  // Fraction part.
  if (i < length && bytes[i] == '.') {
    i++;
    while (i < length && isDigit(bytes[i])) {
      sawDigit = true;
      int d = bytes[i] - '0';
      if (d == 0 && digits.isZero()) {
        fractionDigits++;
      } else if (capturedDigits < kMaxSignificantDigits) {
        digits.mulAddSmall(10, uint32_t(d));
        capturedDigits++;
        fractionDigits++;
      } else {
        if (d != 0) {
          droppedNonzero = true;
        }
      }
      i++;
    }
  }

  if (!sawDigit) {
    return bitsToFloat(kFloatQuietNaNBits);
  }

  // Optional exponent, consumed only if well-formed.
  int explicitExp = 0;
  if (i < length && (bytes[i] == 'e' || bytes[i] == 'E')) {
    uint32_t expCursor = i + 1;
    bool expNegative = false;
    if (expCursor < length && (bytes[expCursor] == '+' || bytes[expCursor] == '-')) {
      expNegative = (bytes[expCursor] == '-');
      expCursor++;
    }
    if (expCursor < length && isDigit(bytes[expCursor])) {
      long value = 0;
      while (expCursor < length && isDigit(bytes[expCursor])) {
        if (value < 1000000) {
          value = value * 10 + (bytes[expCursor] - '0');
        }
        expCursor++;
      }
      explicitExp = int(expNegative ? -value : value);
      i = expCursor;
    }
  }

  // Effective base-10 exponent: value == digits * 10^(decimalExp).
  int decimalExp = explicitExp - fractionDigits + extraIntegerDigits;

  uint32_t signBit = negative ? (uint32_t(1) << 31) : 0;

  if (digits.isZero()) {
    return bitsToFloat(signBit);
  }

  // The decimal order of magnitude is decimalExp plus the captured digit count.
  // Resolving values outside binary32's range here keeps the big-integer powers
  // of ten bounded.
  long magnitude = long(decimalExp) + capturedDigits;
  if (magnitude > kMaxMagnitude) {
    return bitsToFloat(signBit | (uint32_t(kFloatMaxBiasedExp) << kFloatMantissaBits));
  }
  if (magnitude < kMinMagnitude) {
    return bitsToFloat(signBit);
  }

  uint64_t doubleBits = decimalToDouble(negative, digits, decimalExp, droppedNonzero);
  return floatFromDoubleBits(doubleBits);
}

} // namespace binary32
} // namespace wendoo
