import {ExpressionNode, TokenNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {DecFloatType, NumericGenericType, PGenericType, SimpleType, StringType, VoidType, XSequenceType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {IMethodDefinition} from "../../types/_method_definition";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeUtils} from "../_type_utils";
import {BuiltIn, BuiltInMethod} from "../_builtin";
import {Compare} from "./compare";

// "boolc( a = b )" or "xsdbool( a = b )", which are parsed as part of the source
function isBooleanFunction(source: ExpressionNode): boolean {
  const children = source.getChildren();
  return children.length === 4
    && children[0] instanceof TokenNode
    && ["BOOLC", "XSDBOOL"].includes(children[0].concatTokens().toUpperCase());
}

// "s && t", a string template, or a single built-in function with a character-like result, like substring( ) or boolc( )
function isStringExpression(source: ExpressionNode, sourceType: AbstractType | undefined): boolean {
  if (!(source.get() instanceof Expressions.Source)) {
    return false;
  }
  const children = source.getChildren();
  // the operand in front of "&&" can be more than one node, "boolc( a = b ) && t" or "ref->* && t"
  if (isBooleanFunction(source) || source.findDirectTokenByText("&&") !== undefined) {
    return true;
  }
  if (children.length !== 1 || !(children[0] instanceof ExpressionNode)) {
    return false;
  }
  const first = children[0];
  if (first.get() instanceof Expressions.StringTemplate) {
    return true;
  } else if (!(first.get() instanceof Expressions.MethodCallChain) || !(sourceType instanceof StringType)) {
    return false;
  }
  const calls = first.getChildren();
  if (calls.length !== 1 || !(calls[0] instanceof ExpressionNode) || !(calls[0].get() instanceof Expressions.MethodCall)) {
    return false;
  }
  const name = calls[0].findDirectExpression(Expressions.MethodName)?.concatTokens().toUpperCase();
  return name !== undefined && BuiltIn.searchBuiltin(name) !== undefined;
}

/** A numeric argument of a built-in function, like off of substring( ) or the argument of abs( ). A character-like
 * field or literal is converted to a number there, but a string expression, "c && c", a bit expression,
 * "x BIT-AND x", or a built-in function with such a result, "to_upper( c )" or "bit-set( 1 )", is expected to be a
 * syntax error. Returns true if an issue was reported. */
export function checkBuiltinNumericArgument(
  source: ExpressionNode,
  parameterName: string | undefined,
  parameterType: AbstractType | undefined,
  method: BuiltInMethod,
  input: SyntaxInput): boolean {

  if (parameterName === undefined || !(source.get() instanceof Expressions.Source)) {
    return false;
  }

  // the argument of xstrlen( ) is byte-like, but the function is numeric, so a bit expression, "x BIT-AND x" or
  // "bit-set( 1 )", would mix bit operations with a calculation
  if (parameterType instanceof XSequenceType
      && BuiltIn.numericKind(method.getName(), input.scope.getRelease()) !== undefined
      && Compare.isBitExpression(source)) {
    const message = `A bit expression cannot be the argument of the numeric function "${method.getName().toLowerCase()}"`;
    input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    return true;
  }

  // the parameters of type simple are numbers, like occ of repeat( ) or format of escape( )
  if (!(TypeUtils.isNumeric(parameterType)
        || parameterType instanceof NumericGenericType
        || parameterType instanceof SimpleType)) {
    return false;
  }

  let kind: string;
  if (Compare.isCharacterExpression(source, input)) {
    kind = "string";
  } else if (Compare.isBitExpression(source)) {
    kind = "bit";
  } else {
    return false;
  }

  const message = `A ${kind} expression cannot be passed to the numeric parameter "${parameterName.toUpperCase()}"`
    + ` of "${method.getName().toLowerCase()}"`;
  input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
  return true;
}

// The result of a string expression or a built-in string function is character-like, it cannot be passed to a
// numeric formal parameter of a method. Returns true if an issue was reported.
export function checkStringExpression(
  source: ExpressionNode,
  sourceType: AbstractType | undefined,
  parameterName: string | undefined,
  parameterType: AbstractType | undefined,
  method: IMethodDefinition | VoidType,
  input: SyntaxInput): boolean {

  if (method instanceof BuiltInMethod) {
    return checkBuiltinNumericArgument(source, parameterName, parameterType, method, input);
  }

  if (method instanceof VoidType
      || parameterName === undefined
      || !(TypeUtils.isNumeric(parameterType)
        || parameterType instanceof NumericGenericType
        || parameterType instanceof PGenericType
        || parameterType instanceof DecFloatType)
      || isStringExpression(source, sourceType) === false) {
    return false;
  }

  const message = `The result of a string expression cannot be passed to parameter "${parameterName.toUpperCase()}"`;
  input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
  return true;
}
