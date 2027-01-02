import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {CGenericType, CLikeType, CSequenceType, DataReference, NGenericType, NumericGenericType, PGenericType, SimpleType, StructureType, XGenericType, XSequenceType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {TypeUtils} from "./_type_utils";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {IdentifierMeta} from "../types/_typed_identifier";
import {removeEscape} from "../4_file_information/_identifier";

function describe(type: AbstractType): string {
  if (type instanceof StructureType) {
    return type.getQualifiedName() ?? "structure";
  } else if (type instanceof DataReference) {
    return "REF TO " + describe(type.getType());
  }
  return type.toABAP();
}

/** a field symbol with a complete type, "FIELD-SYMBOLS <fs> TYPE i.", takes only data objects that fit its typing,
 * eg. "ASSIGN c3 TO <fs>." with a c LENGTH 3 is an error, as is ASSIGNING a structured table row.
 * An inline declared field symbol takes the type of the data object. Returns true if an issue was reported */
export function checkFieldSymbolTyping(fsTarget: ExpressionNode | undefined,
                                       sourceType: AbstractType | undefined,
                                       input: SyntaxInput): boolean {
  const target = fsTarget?.findDirectExpression(Expressions.TargetFieldSymbol);
  if (target === undefined || sourceType === undefined || target.findDirectExpression(Expressions.TableBody)) {
    return false;
  }
  const name = removeEscape(target.concatTokens());
  const fieldSymbol = input.scope.findVariable(name);
  const fieldSymbolType = fieldSymbol?.getType();
  if (sourceType instanceof StructureType
      && (isElementaryGeneric(fieldSymbolType) || fieldSymbol?.getMeta().includes(IdentifierMeta.GenericLength))) {
    const message = `A structure does not fit the generic elementary typing of field symbol "${name}"`;
    input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
    return true;
  } else if (sourceType instanceof StructureType
      && (fieldSymbolType instanceof CLikeType || fieldSymbolType instanceof SimpleType)
      && new TypeUtils(input.scope).isFlatCharLike(sourceType) === false) {
    // clike and simple take a structure only if it is flat with character-like components only
    const message = `The structure does not fit the typing of field symbol "${name}", it is not flat character-like`;
    input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
    return true;
  }
  if (fieldSymbolType === undefined
      || fieldSymbol?.getMeta().includes(IdentifierMeta.GenericLength)
      || new TypeUtils(input.scope).isFieldSymbolCompatible(sourceType, fieldSymbolType) === true) {
    return false;
  }
  const message = `The type "${describe(sourceType)}" does not fit the type "${describe(fieldSymbolType)}" of field symbol "${name}"`;
  input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
  return true;
}

/** a generic type that takes elementary data objects only, also no flat character-like structure, unlike clike
 * and simple: csequence, xsequence and numeric. c, n, x or p without a length are also elementary, a field symbol
 * typed so is marked with IdentifierMeta.GenericLength */
function isElementaryGeneric(type: AbstractType | undefined): boolean {
  return type instanceof CSequenceType
    || type instanceof XSequenceType
    || type instanceof NumericGenericType
    || type instanceof CGenericType
    || type instanceof NGenericType
    || type instanceof XGenericType
    || type instanceof PGenericType;
}

/** the operand reads a field symbol typed c, n, x or p without a length, "FIELD-SYMBOLS <c> TYPE c.", it takes the
 * length of the data object it points to, which is not known statically */
export function hasGenericLengthFieldSymbol(operand: ExpressionNode, input: SyntaxInput): boolean {
  return operand.findAllExpressions(Expressions.FieldSymbol).some(
    fs => input.scope.findVariable(fs.concatTokens())?.getMeta().includes(IdentifierMeta.GenericLength) === true);
}

/** a data reference with a complete static type, "DATA ref TYPE REF TO i.", takes only references to the same type,
 * eg. "ref = REF #( c3 )." or "GET REFERENCE OF c3 INTO ref." with a c LENGTH 3 is an error.
 * Returns true if an issue was reported */
export function checkDataReferenceTyping(target: ExpressionNode,
                                         sourceType: AbstractType | undefined,
                                         targetType: AbstractType | undefined,
                                         input: SyntaxInput): boolean {
  if (!(sourceType instanceof DataReference)
      || !(targetType instanceof DataReference)
      || new TypeUtils(input.scope).isDataReferenceTypeCompatible(sourceType.getType(), targetType.getType()) === true) {
    return false;
  }
  const message = `The type "${describe(sourceType)}" does not fit the type "${describe(targetType)}" of data reference "${
    target.concatTokens()}"`;
  input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
  return true;
}

/** "REF #( dobj )" has the type of its operand position, eg. "ref = REF #( c3 )." with ref TYPE REF TO i and a
 * c LENGTH 3 is an error. "REF i( dobj )" has the named type. Returns true if an issue was reported */
export function checkRefOperandTyping(operand: ExpressionNode,
                                      sourceType: DataReference,
                                      resultType: DataReference,
                                      typeName: string,
                                      input: SyntaxInput): boolean {
  if (new TypeUtils(input.scope).isDataReferenceTypeCompatible(sourceType.getType(), resultType.getType()) === true) {
    return false;
  }
  const message = `The type "${describe(sourceType)}" of a reference to "${operand.concatTokens()}" does not fit the type "${
    describe(resultType)}" of REF ${typeName}( )`;
  input.issues.push(syntaxIssue(input, operand.getFirstToken(), message));
  return true;
}
