import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {AnyType, CGenericType, CharacterType, CLikeType, CSequenceType, DataType, DateType, HexType, NGenericType, NumericType,
  SimpleType, StringType, StructureType, TableType, TimeType, UnknownType, VoidType, XGenericType, XSequenceType,
  XStringType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {IdentifierMeta} from "../types/_typed_identifier";
import {characterLikeLength, characterStartLength} from "./_character_start";
import {SyntaxInput} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";
import {substringBehindCall} from "./expressions/_substring";
import {FieldChain} from "./expressions/field_chain";
import {FieldLength} from "./expressions/field_length";
import {FieldOffset} from "./expressions/field_offset";
import {Target} from "./expressions/target";

/** a substring as actual parameter: the type of the whole field, and the length of the substring, undefined if it is only
 * known at runtime */
export type Substring = {field: AbstractType, length: number | undefined};

/** true if the actual parameter fits the typing of an IMPORTING parameter: a substring is compared as in isSubstringCompatible,
 * any other source by its type. Call after the syntax of the source has run, which gives the sourceType */
export function isSourceCompatible(source: ExpressionNode, sourceType: AbstractType | undefined,
                                   parameter: AbstractType | undefined, input: SyntaxInput): boolean {
  if (hasVariableLengthBehindCall(source, input) && lengthOf(sourceType) !== undefined) {
    return fitsParameter({field: sourceType!, length: undefined}, parameter);
  }
  const chain = source.getChildren().length === 1 ? source.findDirectExpression(Expressions.FieldChain) : undefined;
  const substring = chain === undefined ? undefined : isSubstringCompatible(parameter, chain, input);
  return substring ?? new TypeUtils(input.scope).isAssignableStrict(sourceType, parameter, source);
}

/** The substring "txt+2(3)" passed to a parameter of a method, given as a Target or a FieldChain, has to have the type and the length
 * of the parameter, or fit its generic type. A substring whose length is only known at runtime, "txt+2(len)", fits every
 * length. Returns undefined if the node is the whole field, or if the type of the field is not c, n, d, t or x, or a
 * structure starting with such fields: then the type of the node decides. Call after the syntax of the node has run */
export function isSubstringCompatible(parameter: AbstractType | undefined, node: ExpressionNode,
                                      input: SyntaxInput): boolean | undefined {
  const substring = findSubstring(node, input);
  return substring === undefined ? undefined : fitsParameter(substring, parameter);
}

/** The substring a Target or a FieldChain stands for, undefined in the cases described at isSubstringCompatible. Constants and
 * field symbols are looked up, so call it in the scope of the statement, after the syntax of the node has run */
export function findSubstring(node: ExpressionNode, input: SyntaxInput): Substring | undefined {
  const type = node.get() instanceof Expressions.FieldChain ? FieldChain.fieldOfSubstring(node) : Target.fieldOfSubstring(node);
  const field = type instanceof TableType && type.isWithHeader() ? type.getRowType() : type;
  const fieldLength = lengthOf(field);
  if (field === undefined || (fieldLength === undefined && isGenericLength(field) === false)) {
    return undefined;
  }
  const {length, whole} = extentOf(node, field, fieldLength, input);
  return whole ? undefined : {field, length};
}

/** true if the substring has the type and the length of the parameter, or fits its generic type */
export function fitsParameter({field, length}: Substring, parameter: AbstractType | undefined): boolean {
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
      || parameter instanceof XSequenceType
      // "<xseq>+1(2)" can be a part of an xstring
      || (field instanceof XSequenceType && parameter instanceof XStringType);
  } else if (parameter instanceof CLikeType) {
    return true;
  } else if (field instanceof CharacterType || field instanceof CGenericType || field instanceof CSequenceType
      || field instanceof StructureType) {
    return (parameter instanceof CharacterType && fits(parameter))
      || parameter instanceof CGenericType
      || parameter instanceof CSequenceType
      || (field instanceof CSequenceType && parameter instanceof StringType);
  }
  // a part of a date, time or numeric text field has type n
  return (parameter instanceof NumericType && fits(parameter))
    || parameter instanceof NGenericType;
}

/** true if the substring fits a parameter of a FORM typed with STRUCTURE: it has to be character-like and to cover the structure,
 * which has to be purely character-like. If the length is only known at runtime, it is checked at runtime */
export function fitsStructureTyping({field, length}: Substring, parameter: AbstractType): boolean {
  if (length === undefined || !(parameter instanceof StructureType) || parameter.containsVoid()) {
    return true;
  }
  const needed = characterLikeLength(parameter);
  return !(field instanceof HexType) && needed !== undefined && length >= needed;
}

/** "method( )-comp+1(len)", "method( )-comp+off" or "CAST ty( ref )->*-comp+1(len)", the length is only known at runtime */
function hasVariableLengthBehindCall(source: ExpressionNode, input: SyntaxInput): boolean {
  const first = source.getFirstChild()?.get();
  if (!(first instanceof Expressions.Cast || first instanceof Expressions.MethodCallChain)
      || source.findDirectExpression(Expressions.Source) !== undefined) {
    return false;
  }
  const {offset, length} = substringBehindCall(source);
  if (length === undefined) {
    // behind a CAST it has the length of the whole field
    return offset !== undefined && first instanceof Expressions.MethodCallChain && FieldOffset.value(offset, input) === undefined;
  }
  return length.findDirectExpression(Expressions.SimpleFieldChain2) !== undefined
    && FieldLength.value(length, input) === undefined;
}

function isGenericLength(field: AbstractType): boolean {
  return field instanceof CGenericType || field instanceof NGenericType || field instanceof XGenericType
    || field instanceof CSequenceType || field instanceof XSequenceType;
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

/** "<c>" or "<c>+1(3)" with "FIELD-SYMBOLS <c> TYPE c.", the substring is generic too, also with a static length. The node is
 * a Target or a FieldChain, call it in the scope of the statement */
export function hasGenericLength(node: ExpressionNode, input: SyntaxInput): boolean {
  const symbol = node.findDirectExpression(Expressions.TargetFieldSymbol)
    ?? node.findDirectExpression(Expressions.SourceFieldSymbol);
  return symbol !== undefined
    && input.scope.findVariable(symbol.concatTokens())?.getMeta().includes(IdentifierMeta.GenericLength) === true;
}

/** length: undefined if it is only known at runtime, whole: a date, time or structure which is taken completely, "dat(8)",
 * keeps its type */
function extentOf(node: ExpressionNode, field: AbstractType, fieldLength: number | undefined,
                  input: SyntaxInput): {length: number | undefined, whole: boolean} {
  if (field instanceof CSequenceType || field instanceof XSequenceType || hasGenericLength(node, input)) {
    return {length: undefined, whole: false};
  }
  const offsetNode = node.findDirectExpression(Expressions.FieldOffset);
  const lengthNode = node.findDirectExpression(Expressions.FieldLength);
  const offset = offsetNode === undefined ? 0 : FieldOffset.value(offsetNode, input);
  const isRest = lengthNode === undefined || FieldLength.isFull(lengthNode);
  const rest = offset === undefined || fieldLength === undefined ? undefined : fieldLength - offset;
  const length = isRest ? rest : FieldLength.value(lengthNode, input);

  // a length can take the whole character-like initial part of a structure, but not the whole structure
  const keepsType = field instanceof DateType || field instanceof TimeType
    || (field instanceof StructureType && (isRest || characterLikeLength(field) !== undefined));
  return {length, whole: keepsType && offset === 0 && length === fieldLength};
}
