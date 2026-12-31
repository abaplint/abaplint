import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {AnyType, CharacterType, CLikeType, DataType, DateType, EnumType, SimpleType, StringType, StructureType, TableType, TimeType,
  UnknownType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";

/** a source or a target of CORRESPONDING or MOVE-CORRESPONDING, "name" is used in the messages */
export type CorrespondingOperand = {name: string, token: AbstractToken, type: AbstractType | undefined};

/** the first problem of the operands of CORRESPONDING or MOVE-CORRESPONDING, returns true if an issue is reported */
export function checkCorrespondingOperands(source: CorrespondingOperand, target: CorrespondingOperand, input: SyntaxInput): boolean {
  return checkStructured(source, input)
    || checkStructured(target, input)
    || checkSameKind(source, target, input)
    || checkRows(source, target, input);
}

/** an operand must be a structure or an internal table */
export function checkStructured(operand: CorrespondingOperand, input: SyntaxInput): boolean {
  if (kindOf(operand.type) !== "elementary") {
    return false;
  }
  return report(operand.token, `${operand.name} is not a structure or an internal table`, input);
}

/** DISCARDING DUPLICATES is about the keys of a target table */
export function checkDiscarding(source: CorrespondingOperand, input: SyntaxInput): boolean {
  // the generic types can be anything elementary or structured, nothing is known about them
  if (kindOf(source.type) !== "structure" || isGenericStructure(source.type)) {
    return false;
  }
  return report(source.token, `DISCARDING DUPLICATES is only possible with internal tables, ${source.name} is a structure`, input);
}

/** both are structures, or both are internal tables */
function checkSameKind(source: CorrespondingOperand, target: CorrespondingOperand, input: SyntaxInput): boolean {
  const sourceKind = kindOf(source.type);
  const targetKind = kindOf(target.type);
  if (sourceKind === undefined || targetKind === undefined || sourceKind === targetKind) {
    return false;
  }
  return report(source.token, `${source.name} and ${target.name} must be both structures or both internal tables`, input);
}

/** Two structured rows are assigned by component. If one of them is not structured, the row is assigned as a whole,
 *  and has to be convertible */
export function checkRows(source: CorrespondingOperand, target: CorrespondingOperand, input: SyntaxInput): boolean {
  if (kindOf(source.type) !== "table" || kindOf(target.type) !== "table") {
    return false;
  }
  if (isRowConvertible((source.type as TableType).getRowType(), (target.type as TableType).getRowType(), input)) {
    return false;
  }
  return report(source.token, `the rows of ${source.name} cannot be converted to the rows of ${target.name}`, input);
}

function isRowConvertible(source: AbstractType, target: AbstractType, input: SyntaxInput): boolean {
  if (kindOf(source) === undefined || kindOf(target) === undefined
      || (source instanceof StructureType && target instanceof StructureType)) {
    return true;
  }

  // isAssignable() does not refuse all of these
  if (source instanceof TableType !== target instanceof TableType
      || TypeUtils.isReference(source) !== TypeUtils.isReference(target)
      || (source instanceof DateType && target instanceof TimeType)
      || (source instanceof TimeType && target instanceof DateType)) {
    return false;
  } else if (target instanceof EnumType && !(source instanceof EnumType)) {
    return false;
  } else if (source instanceof EnumType
      && !(target instanceof EnumType || target instanceof CharacterType || target instanceof StringType)) {
    return false;
  }
  return new TypeUtils(input.scope).isAssignable(source, target);
}

function kindOf(type: AbstractType | undefined): "structure" | "table" | "elementary" | undefined {
  if (type === undefined
      || type instanceof VoidType
      || type instanceof UnknownType
      || type instanceof AnyType
      || type instanceof DataType) {
    return undefined;
  } else if (type instanceof TableType) {
    // the name of a table with a header line is the header line
    return type.isWithHeader() ? kindOf(type.getRowType()) : "table";
  } else if (type instanceof StructureType || isGenericStructure(type)) {
    return "structure";
  }
  return "elementary";
}

/** flat structures fit these generic types */
function isGenericStructure(type: AbstractType | undefined): boolean {
  return type instanceof SimpleType || type instanceof CLikeType;
}

function report(token: AbstractToken, message: string, input: SyntaxInput): true {
  input.issues.push(syntaxIssue(input, token, "CORRESPONDING, " + message));
  return true;
}
