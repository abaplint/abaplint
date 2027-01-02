import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {ObjectReferenceType} from "../../types/basic";
import {BuiltIn, BuiltinFloatingPoint, BuiltinNumericKind} from "../_builtin";
import {ObjectOriented} from "../_object_oriented";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {removeEscape} from "../../4_file_information/_identifier";

// the expressions between a call and its arguments, "round( val = x dec = 0 )"
const ARGUMENT_EXPRESSIONS = [Expressions.MethodCallParam, Expressions.MethodParameters,
  Expressions.ParameterListS, Expressions.ParameterS];

type Found = {float?: ExpressionNode, decfloat?: ExpressionNode};

/** An arithmetic expression has one calculation type, a floating point function, "sin( )", and a rounding
 * function, "round( )", cannot both be part of it, at any nesting depth:
 * "x = i + round( val = r * sin( a ) dec = 0 )" is "Illegal combination of mathematical functions".
 * One pass over the statement, each outermost Source starts an arithmetic expression */
export function checkMathFunctions(statement: StatementNode, input: SyntaxInput): void {
  for (const child of statement.getChildren()) {
    if (child instanceof ExpressionNode) {
      walk(child, input, undefined);
    }
  }
}

/** found is the arithmetic expression the node is part of, undefined when the node is outside of one */
function walk(node: ExpressionNode, input: SyntaxInput, found: Found | undefined): void {
  const get = node.get();
  if (get instanceof Expressions.Source && found === undefined) {
    const expression: Found = {};
    walkChildren(node, input, expression);
    report(expression, input);
  } else if (found === undefined) {
    walkChildren(node, input, undefined);
  } else if (get instanceof Expressions.Source || ARGUMENT_EXPRESSIONS.some(e => get instanceof e)) {
    walkChildren(node, input, found);
  } else if (get instanceof Expressions.MethodCallChain) {
    const call = mathCall(node, input);
    if (call === undefined) {
      // not part of the arithmetic expression, its sources are expressions of their own
      walkChildren(node, input, undefined);
      return;
    }
    const floatingPoint = BuiltIn.floatingPoint(name(call));
    if (floatingPoint === BuiltinFloatingPoint.Binary) {
      found.float = found.float ?? call;
    } else if (floatingPoint === BuiltinFloatingPoint.Decimal) {
      found.decfloat = found.decfloat ?? call;
    }
    walkChildren(call, input, found);
  } else {
    walkChildren(node, input, undefined);
  }
}

function walkChildren(node: ExpressionNode, input: SyntaxInput, found: Found | undefined): void {
  for (const child of node.getChildren()) {
    if (child instanceof ExpressionNode) {
      walk(child, input, found);
    }
  }
}

function report(found: Found, input: SyntaxInput): void {
  if (found.float === undefined || found.decfloat === undefined) {
    return;
  }
  const later = found.float.getFirstToken().getStart().isAfter(found.decfloat.getFirstToken().getStart())
    ? found.float : found.decfloat;
  const message = "Illegal combination of mathematical functions, " + name(found.float).toLowerCase()
    + "( ) and " + name(found.decfloat).toLowerCase() + "( ) in one arithmetic expression";
  input.issues.push(syntaxIssue(input, later.getFirstToken(), message));
}

/** the call of a built-in function which is part of the arithmetic expression around it: a floating point
 * function, a rounding function, or a numeric function which takes the calculation type of its argument,
 * "abs( )" or "nmax( )". Not a method, "lo->round( )", a chain, "sin( )->foo( )", or any other built-in
 * function, "strlen( )", which is an expression of its own */
function mathCall(chain: ExpressionNode, input: SyntaxInput): ExpressionNode | undefined {
  const call = chain.getChildren()[0];
  if (chain.getChildren().length !== 1
      || !(call instanceof ExpressionNode)
      || !(call.get() instanceof Expressions.MethodCall)) {
    return undefined;
  }
  const upper = name(call);
  if (isBuiltin(upper, input) === false) {
    return undefined;
  }
  const kind = BuiltIn.numericKind(upper, input.scope.getRelease());
  if (BuiltIn.floatingPoint(upper) === undefined
      && kind !== BuiltinNumericKind.Unary && kind !== BuiltinNumericKind.Calculation) {
    return undefined;
  }
  return call;
}

function name(call: ExpressionNode): string {
  return removeEscape(call.findDirectExpression(Expressions.MethodName)?.concatTokens() ?? "").toUpperCase();
}

// a method of the class itself comes before a built-in function of the same name
function isBuiltin(upper: string, input: SyntaxInput): boolean {
  const meType = input.scope.findVariable("me")?.getType();
  if (meType instanceof ObjectReferenceType) {
    const def = input.scope.findObjectDefinition(meType.getIdentifierName());
    if (new ObjectOriented(input.scope).searchMethodName(def, upper).method !== undefined) {
      return false;
    }
  }
  return BuiltIn.searchBuiltin(upper) !== undefined;
}
