import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {AnyType, CGenericType, CharacterType, CLikeType, CSequenceType, DataType, DateType, HexType, NGenericType, NumericType,
  SimpleType, StructureType, TableType, TimeType, UnknownType, VoidType, XGenericType, XSequenceType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {IdentifierMeta} from "../types/_typed_identifier";
import {characterLikeLength, characterStartLength} from "./_character_start";
import {SyntaxInput} from "./_syntax_input";
import {FieldLength} from "./expressions/field_length";
import {FieldOffset} from "./expressions/field_offset";
import {Target} from "./expressions/target";

/** The substring "txt+2(3)" passed to an EXPORTING or CHANGING parameter of a method has to have the type and the length
 * of the parameter, or fit its generic type. A substring whose length is only known at runtime, "txt+2(len)", fits every
 * length. Returns undefined if the target is the whole field, or if the type of the field is not c, n, d, t or x, or a
 * structure starting with such fields: then the type of the target decides. Call after the syntax of the target has run */
export function isSubstringCompatible(parameter: AbstractType | undefined, target: ExpressionNode,
                                      input: SyntaxInput): boolean | undefined {
  const type = Target.fieldOfSubstring(target);
  const field = type instanceof TableType && type.isWithHeader() ? type.getRowType() : type;
  const fieldLength = lengthOf(field);
  if (field === undefined || (fieldLength === undefined && isGenericLength(field) === false)) {
    return undefined;
  }
  const {length, whole} = extentOf(target, field, fieldLength, input);
  if (whole) {
    return undefined;
  }

  if (parameter === undefined
      || parameter instanceof VoidType
      || parameter instanceof UnknownType
      || parameter instanceof AnyType
      || parameter instanceof DataType
      || parameter instanceof SimpleType) {
    return true;
  }

  const fits = (type: {getLength(): number}) => length === undefined || length === type.getLength();

  if (field instanceof HexType || field instanceof XGenericType || field instanceof XSequenceType) {
    return (parameter instanceof HexType && fits(parameter))
      || parameter instanceof XGenericType
      || parameter instanceof XSequenceType;
  } else if (parameter instanceof CLikeType) {
    return true;
  } else if (field instanceof CharacterType || field instanceof CGenericType || field instanceof StructureType) {
    return (parameter instanceof CharacterType && fits(parameter))
      || parameter instanceof CGenericType
      || parameter instanceof CSequenceType;
  }
  // a part of a date, time or numeric text field has type n
  return (parameter instanceof NumericType && fits(parameter))
    || parameter instanceof NGenericType;
}

function isGenericLength(field: AbstractType): boolean {
  return field instanceof CGenericType || field instanceof NGenericType || field instanceof XGenericType
    || field instanceof XSequenceType;
}

/** the length of the field an offset or length can access */
function lengthOf(field: AbstractType | undefined): number | undefined {
  if (field instanceof DateType) {
    return 8;
  } else if (field instanceof TimeType) {
    return 6;
  } else if (field instanceof StructureType) {
    return characterLikeLength(field) ?? characterStartLength(field);
  } else if (field instanceof CharacterType || field instanceof NumericType || field instanceof HexType) {
    return field.getLength();
  }
  return undefined;
}

/** "<c>+1(3)" with "FIELD-SYMBOLS <c> TYPE c.", the substring is generic too, also with a static length */
function hasGenericLength(target: ExpressionNode, input: SyntaxInput): boolean {
  const symbol = target.findDirectExpression(Expressions.TargetFieldSymbol);
  return symbol !== undefined
    && input.scope.findVariable(symbol.concatTokens())?.getMeta().includes(IdentifierMeta.GenericLength) === true;
}

/** length: undefined if it is only known at runtime, whole: a date, time or structure which is taken completely, "dat(8)",
 * keeps its type */
function extentOf(target: ExpressionNode, field: AbstractType, fieldLength: number | undefined,
                  input: SyntaxInput): {length: number | undefined, whole: boolean} {
  if (hasGenericLength(target, input)) {
    return {length: undefined, whole: false};
  }
  const offsetNode = target.findDirectExpression(Expressions.FieldOffset);
  const lengthNode = target.findDirectExpression(Expressions.FieldLength);
  const offset = offsetNode === undefined ? 0 : FieldOffset.value(offsetNode, input);
  const isRest = lengthNode === undefined || FieldLength.isFull(lengthNode);
  const rest = offset === undefined || fieldLength === undefined ? undefined : fieldLength - offset;
  const length = isRest ? rest : FieldLength.value(lengthNode, input);

  // a length can take the whole character-like initial part of a structure, but not the whole structure
  const keepsType = field instanceof DateType || field instanceof TimeType
    || (field instanceof StructureType && (isRest || characterLikeLength(field) !== undefined));
  return {length, whole: keepsType && offset === 0 && length === fieldLength};
}
