import {AbstractType} from "../abap/types/basic/_abstract_type";
import {CharacterType, DateType, DecFloat16Type, DecFloat34Type, FloatingPointType, FloatType, HexType, Integer8Type, IntegerType,
  NumericType, PackedType, StringType, TimeType, UTCLongType, XStringType} from "../abap/types/basic";
import {ILiteral} from "./_literal";

/** The type if it is elementary and completely known, undefined for structures, tables, references, enumerated, generic,
 * void and unknown types */
export function elementaryType(type: AbstractType | undefined): AbstractType | undefined {
  if (type instanceof FloatingPointType) {
    // dictionary types, decfloat16 cannot be told apart from f
    return type.getLength() === 34 ? new DecFloat34Type() : undefined;
  }
  const elementary = [CharacterType, StringType, NumericType, DateType, TimeType, IntegerType, Integer8Type, PackedType,
    FloatType, DecFloat16Type, DecFloat34Type, HexType, XStringType, UTCLongType];
  return elementary.some(e => type instanceof e) ? type : undefined;
}

/** the places in front of the decimal point */
function integerDigits(type: PackedType): number {
  return type.getLength() * 2 - 1 - type.getDecimals();
}

/** the largest number of digits of an integer type */
function maxDigits(type: IntegerType | Integer8Type): number {
  return type instanceof Integer8Type ? 19 : {1: 3, 2: 5, 4: 10}[type.getBytes()];
}

function integerRange(type: IntegerType | Integer8Type): {min: bigint, max: bigint} {
  if (type instanceof Integer8Type) {
    return {min: -(BigInt(2) ** BigInt(63)), max: BigInt(2) ** BigInt(63) - BigInt(1)};
  } else if (type.getBytes() === 1) {
    return {min: BigInt(0), max: BigInt(255)};
  }
  const limit = BigInt(2) ** BigInt(type.getBytes() * 8 - 1);
  return {min: -limit, max: limit - BigInt(1)};
}

/** the number in a literal, without leading and trailing zeros that do not matter */
function parseNumber(value: string): {negative: boolean, integer: string, decimals: string} | undefined {
  const match = value.match(/^ *([-+]?)(\d+)(?:\.(\d+))?(-?) *$/);
  if (match === null || (match[1] !== "" && match[4] !== "")) {
    return undefined;
  }
  return {
    negative: match[1] === "-" || match[4] === "-",
    integer: match[2].replace(/^0+/, ""),
    decimals: (match[3] ?? "").replace(/0+$/, ""),
  };
}

function numberFits(value: string, target: AbstractType): boolean {
  const num = parseNumber(value);
  if (num === undefined) {
    return false;
  } else if (target instanceof IntegerType || target instanceof Integer8Type) {
    const range = integerRange(target);
    const int = BigInt((num.negative ? "-" : "") + (num.integer || "0"));
    return num.decimals === "" && int >= range.min && int <= range.max;
  } else if (target instanceof PackedType) {
    return num.integer.length <= integerDigits(target) && num.decimals.length <= target.getDecimals();
  }
  const digits = num.integer.length + num.decimals.length;
  if (target instanceof DecFloat34Type) {
    return digits <= 34;
  } else if (target instanceof DecFloat16Type) {
    return digits <= 16;
  }
  return target instanceof FloatType && digits <= 15;
}

/** True if the target takes the value of the literal as it is, "1" and '1.50' for numbers, 'abc' for text of 3 characters.
 * The backquote literals have type string and keep their trailing blanks */
export function literalFits(literal: ILiteral, isString: boolean, target: AbstractType): boolean {
  const value = literal.value;
  if (target instanceof NumericType) {
    const digits = literal.integer ? value.replace(/^\+?0*/, "") : value;
    return (literal.integer || digits !== "") && /^\d*$/.test(digits) && digits.length <= target.getLength();
  } else if (literal.integer) {
    return numberFits(value, target);
  } else if (target instanceof CharacterType) {
    return value.trimEnd().length <= target.getLength();
  } else if (target instanceof StringType) {
    // trailing blanks are lost, "text = ' '" gives an empty string
    return isString || value.endsWith(" ") === false;
  } else if (target instanceof DateType) {
    return /^\d{8}$/.test(value);
  } else if (target instanceof TimeType) {
    return /^\d{6}$/.test(value);
  } else if (target instanceof HexType) {
    return /^([0-9A-F]{2})*$/.test(value) && value.length <= target.getLength() * 2;
  } else if (target instanceof XStringType) {
    return /^([0-9A-F]{2})*$/.test(value);
  } else if (target instanceof UTCLongType) {
    return /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d([.,]\d{1,7})?$/.test(value);
  }
  return numberFits(value, target);
}

/** True if the conversion between two different elementary types keeps every value of the source */
export function isLossless(source: AbstractType, target: AbstractType): boolean {
  if (source instanceof CharacterType) {
    return target instanceof StringType
      || (target instanceof CharacterType && target.getLength() >= source.getLength());
  } else if (source instanceof NumericType || source instanceof DateType || source instanceof TimeType) {
    const length = source instanceof NumericType ? source.getLength() : source instanceof DateType ? 8 : 6;
    return target instanceof StringType
      || ((target instanceof CharacterType || target instanceof NumericType) && target.getLength() >= length);
  } else if (source instanceof IntegerType || source instanceof Integer8Type) {
    if (target instanceof IntegerType || target instanceof Integer8Type) {
      const from = integerRange(source);
      const to = integerRange(target);
      return to.min <= from.min && to.max >= from.max;
    } else if (target instanceof PackedType) {
      return integerDigits(target) >= maxDigits(source);
    }
    return target instanceof DecFloat34Type
      || (source instanceof IntegerType && (target instanceof DecFloat16Type || target instanceof FloatType));
  } else if (source instanceof PackedType) {
    const digits = source.getLength() * 2 - 1;
    if (target instanceof PackedType) {
      return target.getDecimals() >= source.getDecimals() && integerDigits(target) >= integerDigits(source);
    } else if (target instanceof IntegerType || target instanceof Integer8Type) {
      // a number with fewer digits than the largest one always fits, a negative one does not fit in one byte
      return source.getDecimals() === 0 && integerRange(target).min < BigInt(0) && digits < maxDigits(target);
    }
    return target instanceof DecFloat34Type || (target instanceof DecFloat16Type && digits <= 16);
  } else if (source instanceof DecFloat16Type) {
    return target instanceof DecFloat34Type;
  } else if (source instanceof HexType) {
    return target instanceof XStringType
      || target instanceof StringType
      || (target instanceof HexType && target.getLength() >= source.getLength())
      || (target instanceof CharacterType && target.getLength() >= source.getLength() * 2);
  } else if (source instanceof XStringType) {
    return target instanceof StringType;
  } else if (source instanceof UTCLongType) {
    return target instanceof StringType || (target instanceof CharacterType && target.getLength() >= 27);
  }
  return false;
}
