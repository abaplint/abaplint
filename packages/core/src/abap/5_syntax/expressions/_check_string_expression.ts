import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {NumericGenericType, StringType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {IMethodDefinition} from "../../types/_method_definition";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeUtils} from "../_type_utils";
import {BuiltIn, BuiltInMethod} from "../_builtin";

// "s && t", a string template, or a single built-in string function like substring( )
function isStringExpression(source: ExpressionNode, sourceType: AbstractType | undefined): boolean {
  if (!(source.get() instanceof Expressions.Source)) {
    return false;
  }
  const children = source.getChildren();
  if (children.length >= 3 && children[1].concatTokens() === "&&") {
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

// The result of a string expression or a built-in string function is a string, the system refuses to
// pass it to a numeric formal parameter of a method. Returns true if an issue was reported.
export function checkStringExpression(
  source: ExpressionNode,
  sourceType: AbstractType | undefined,
  parameterName: string | undefined,
  parameterType: AbstractType | undefined,
  method: IMethodDefinition | VoidType,
  input: SyntaxInput): boolean {

  if (method instanceof VoidType
      || method instanceof BuiltInMethod
      || parameterName === undefined
      || !(TypeUtils.isNumeric(parameterType) || parameterType instanceof NumericGenericType)
      || isStringExpression(source, sourceType) === false) {
    return false;
  }

  const message = `The result of a string expression cannot be passed to parameter "${parameterName.toUpperCase()}"`;
  input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
  return true;
}
