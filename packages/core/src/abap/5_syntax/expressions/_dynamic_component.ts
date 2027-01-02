import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../nodes";
import {InstanceArrow} from "../../1_lexer/tokens";
import {AbstractType} from "../../types/basic/_abstract_type";
import {DataReference, EnumType, Integer8Type, IntegerType, NGenericType, NumericGenericType, StringType, StructureType, TableType,
  UnknownType, VoidType} from "../../types/basic";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {ReferenceType} from "../_reference";
import {TypeUtils} from "../_type_utils";
import {Constant} from "./constant";
import {FieldChain} from "./field_chain";

/** The component or attribute whose name is given in parentheses, "struct-(name)" or an arrow and "(name)". It is found at runtime,
 * so the result is void. "context" is the type in front of the operator, "operator" the dash or the arrow, and "name" the
 * FieldChain or Constant in the parentheses */
export function dynamicComponentType(context: AbstractType | undefined, operator: ExpressionNode | TokenNode,
                                     name: ExpressionNode, input: SyntaxInput): AbstractType {
  const isArrow = operator.get() instanceof InstanceArrow;
  // the name is always read, for its own errors and references
  const nameType = name.get() instanceof Expressions.FieldChain
    ? FieldChain.runSyntax(name, input, ReferenceType.DataReadReference)
    : Constant.runSyntax(name, input);

  let message: string | undefined = undefined;
  if (isArrow && hasAttributes(context) === false) {
    message = `"${operator.concatTokens()}(${name.concatTokens()})" is only possible behind a reference to an object or a structure`;
  } else if (isArrow === false && hasComponents(context) === false) {
    message = `"${operator.concatTokens()}(${name.concatTokens()})" is only possible behind a structure`;
  } else if (name.findDirectExpression(Expressions.FieldOffset) || name.findDirectExpression(Expressions.FieldLength)) {
    message = `"${name.concatTokens()}", an offset or length is not possible for the name of a component`;
  } else if (isName(nameType, input) === false && (isArrow || isNumber(nameType) === false)) {
    message = `"${name.concatTokens()}" cannot hold the name of a component, a character-like data object is expected`;
  }
  // an issue inside of the parentheses makes the type void, so it is not reported twice
  if (message !== undefined) {
    input.issues.push(syntaxIssue(input, name.getFirstToken(), message));
  }
  return VoidType.get(CheckSyntaxKey);
}

function isOpen(type: AbstractType | undefined): boolean {
  return type === undefined || type instanceof VoidType || type instanceof UnknownType;
}

function hasAttributes(type: AbstractType | undefined): boolean {
  if (type instanceof DataReference) {
    const data = type.getType();
    return TypeUtils.isReference(data) === false && (hasComponents(data) || (data.isGeneric() && !(data instanceof TableType)));
  }
  return isOpen(type) || TypeUtils.isReference(type);
}

function hasComponents(type: AbstractType | undefined): boolean {
  return isOpen(type)
    || type instanceof StructureType
    || (type instanceof TableType && type.isWithHeader());
}

/** c, n, d, t, string, or a flat character-like structure */
function isName(type: AbstractType | undefined, input: SyntaxInput): boolean {
  const field = TypeUtils.withoutHeader(type);
  return field === undefined
    || field instanceof StringType
    || field instanceof NGenericType
    || (!(field instanceof NumericGenericType) && new TypeUtils(input.scope).isFlatCharLike(field));
}

/** the position of the component, possible behind a dash only */
function isNumber(type: AbstractType | undefined): boolean {
  const field = TypeUtils.withoutHeader(type);
  return field instanceof IntegerType
    || field instanceof Integer8Type
    // the values of an enumerated type are of type i, unless it has another base type
    || (field instanceof EnumType && (field.getBaseType() === undefined || isNumber(field.getBaseType())));
}
