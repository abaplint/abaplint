import {CharacterType, DateType, DecFloat16Type, DecFloat34Type, FloatingPointType, FloatType, HexType, Integer8Type, IntegerType, NumericType, PackedType, StructureType, TimeType, UTCLongType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {alignment, columns} from "./_character_start";
import {numericByteLength} from "./expressions/_substring";

/** A fragment of the Unicode fragment view, offset and length in bytes, a character takes two bytes */
export interface IFragment {
  /** "c" for character-like, "x" for byte-like, otherwise the type of a single field */
  readonly kind: string;
  readonly offset: number;
  readonly bytes: number;
}

/** The Unicode fragment view of a flat structure: neighbouring fields of type c, n, d and t form one
 * character-like fragment, neighbouring fields of type x one byte-like fragment, and every other field,
 * like i, int8, p, f and utclong, is a fragment of its own. The alignment gaps are kept in the offsets.
 * Returns undefined for a deep structure and for one with void, unknown or generic components */
export function fragmentView(structure: StructureType): IFragment[] | undefined {
  const fields: IFragment[] = [];
  if (layout(structure, 0, fields) === undefined) {
    return undefined;
  }

  const ret: IFragment[] = [];
  for (const field of fields) {
    const last = ret[ret.length - 1];
    if (last !== undefined
        && (field.kind === "c" || field.kind === "x")
        && last.kind === field.kind
        && last.offset + last.bytes === field.offset) {
      ret[ret.length - 1] = {kind: last.kind, offset: last.offset, bytes: last.bytes + field.bytes};
    } else {
      ret.push(field);
    }
  }
  return ret;
}

/** Casting check of the classic STRUCTURE typing: the fragment view of the actual structure must start
 * with the fragment view of the formal one, the last formal fragment may be the initial part of a longer
 * character-like or byte-like fragment. Returns undefined if one of the fragment views is not known */
export function fragmentViewCovers(source: StructureType, target: StructureType): boolean | undefined {
  const sourceView = fragmentView(source);
  const targetView = fragmentView(target);
  if (sourceView === undefined || targetView === undefined) {
    return undefined;
  } else if (targetView.length > sourceView.length) {
    return false;
  }

  for (let i = 0; i < targetView.length; i++) {
    const s = sourceView[i];
    const t = targetView[i];
    if (s.kind !== t.kind || s.offset !== t.offset) {
      return false;
    } else if (s.bytes === t.bytes) {
      continue;
    }
    const last = i === targetView.length - 1;
    if (last === false || (t.kind !== "c" && t.kind !== "x") || t.bytes > s.bytes) {
      return false;
    }
  }
  return true;
}

/** Conversion between two flat structures: the fragment views have to match over the length of the
 * shorter one. All fragments but the last of the view with fewer fragments are the same in both, the
 * last one is at the same place and of the same kind, a character-like or byte-like one at most as long
 * as the other, a numeric one of the same length. With the same number of fragments, the last two
 * character-like or byte-like fragments may differ in length. Returns undefined if one of the fragment
 * views is not known */
export function fragmentViewsMatch(source: StructureType, target: StructureType): boolean | undefined {
  const sourceView = fragmentView(source);
  const targetView = fragmentView(target);
  if (sourceView === undefined || targetView === undefined) {
    return undefined;
  }

  const shorter = sourceView.length <= targetView.length ? sourceView : targetView;
  const longer = shorter === sourceView ? targetView : sourceView;
  for (let i = 0; i < shorter.length; i++) {
    const s = shorter[i];
    const l = longer[i];
    if (s.kind !== l.kind || s.offset !== l.offset) {
      return false;
    } else if (s.bytes === l.bytes) {
      continue;
    }
    const last = i === shorter.length - 1;
    if (last === false || (s.kind !== "c" && s.kind !== "x")) {
      return false;
    } else if (shorter.length < longer.length && s.bytes > l.bytes) {
      return false;
    }
  }
  return true;
}

// appends the fields of the structure, returns the offset after it, or undefined if the layout is not known
function layout(structure: StructureType, offset: number, fields: IFragment[]): number | undefined {
  for (const component of columns(structure)) {
    const type = component.type;
    const start = align(offset, alignment(type));
    if (type instanceof StructureType) {
      const end = layout(type, start, fields);
      if (end === undefined) {
        return undefined;
      }
      // the length of a structure is a multiple of its alignment
      offset = align(end, alignment(type));
      continue;
    }
    const field = elementary(type);
    if (field === undefined) {
      return undefined;
    }
    fields.push({kind: field.kind, offset: start, bytes: field.bytes});
    offset = start + field.bytes;
  }
  return offset;
}

function align(offset: number, to: number): number {
  return Math.ceil(offset / to) * to;
}

function elementary(type: AbstractType): {kind: string, bytes: number} | undefined {
  if (type instanceof CharacterType || type instanceof NumericType) {
    return {kind: "c", bytes: type.getLength() * 2};
  } else if (type instanceof DateType) {
    return {kind: "c", bytes: 16};
  } else if (type instanceof TimeType) {
    return {kind: "c", bytes: 12};
  } else if (type instanceof HexType) {
    return {kind: "x", bytes: type.getLength()};
  } else if (type instanceof UTCLongType) {
    return {kind: "utclong", bytes: 8};
  }

  const bytes = numericByteLength(type);
  if (bytes === undefined) {
    return undefined;
  } else if (type instanceof IntegerType || type instanceof Integer8Type) {
    return {kind: "i", bytes};
  } else if (type instanceof PackedType) {
    return {kind: "p", bytes};
  } else if (type instanceof FloatType || type instanceof FloatingPointType
      || type instanceof DecFloat16Type || type instanceof DecFloat34Type) {
    // a dictionary floating point type does not tell f and decfloat16 apart
    return {kind: "float", bytes};
  }
  return undefined;
}
