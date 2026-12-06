import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {ObjectReferenceType} from "../../types/basic";
import {BuiltIn, BuiltinFloatingPoint, BuiltinNumericKind} from "../_builtin";
import {ObjectOriented} from "../_object_oriented";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

// the expressions between a call and its arguments, "round( val = x dec = 0 )"
const ARGUMENT_EXPRESSIONS = [Expressions.MethodCallParam, Expressions.MethodParameters,
  Expressions.ParameterListS, Expressions.ParameterS];

// sources already looked at as part of an enclosing arithmetic expression
const checked = new WeakSet<ExpressionNode>();

/** An arithmetic expression has one calculation type, a floating point function, "sin( )", and a rounding
 * function, "round( )", cannot both be part of it, at any nesting depth:
 * "x = i + round( val = r * sin( a ) dec = 0 )" is "Illegal combination of mathematical functions" */
export function checkMathFunctions(source: ExpressionNode, input: SyntaxInput): void {
  if (checked.has(source)) {
    return;
  }
  checked.add(source);

  const found: {float?: ExpressionNode, decfloat?: ExpressionNode} = {};
  collect(source, input, found);
  if (found.float !== undefined && found.decfloat !== undefined) {
    const later = found.float.getFirstToken().getStart().isAfter(found.decfloat.getFirstToken().getStart())
      ? found.float : found.decfloat;
    const message = "Illegal combination of mathematical functions, " + name(found.float).toLowerCase()
      + "( ) and " + name(found.decfloat).toLowerCase() + "( ) in one arithmetic expression";
    input.issues.push(syntaxIssue(input, later.getFirstToken(), message));
  }
}

function collect(node: ExpressionNode, input: SyntaxInput, found: {float?: ExpressionNode, decfloat?: ExpressionNode}) {
  for (const child of node.getChildren()) {
    if (!(child instanceof ExpressionNode)) {
      continue;
    }
    const get = child.get();
    if (get instanceof Expressions.Source) {
      checked.add(child);
      collect(child, input, found);
    } else if (get instanceof Expressions.MethodCallChain) {
      // a call of a built-in function only, not a method, "lo->round( )", nor a chain, "sin( )->foo( )"
      const call = child.getChildren()[0];
      if (child.getChildren().length !== 1
          || !(call instanceof ExpressionNode)
          || !(call.get() instanceof Expressions.MethodCall)) {
        continue;
      }
      const upper = name(call);
      if (isBuiltin(upper, input) === false) {
        continue;
      }
      const floatingPoint = BuiltIn.floatingPoint(upper);
      const kind = BuiltIn.numericKind(upper, input.scope.getRelease());
      if (floatingPoint === BuiltinFloatingPoint.Binary) {
        found.float = found.float ?? call;
      } else if (floatingPoint === BuiltinFloatingPoint.Decimal) {
        found.decfloat = found.decfloat ?? call;
      } else if (kind !== BuiltinNumericKind.Unary && kind !== BuiltinNumericKind.Calculation) {
        // the other numeric functions, "abs( )" or "nmax( )", take the calculation type of their argument and are
        // part of the same expression, any other built-in function, "strlen( )", is an expression of its own
        continue;
      }
      collect(call, input, found);
    } else if (ARGUMENT_EXPRESSIONS.some(e => get instanceof e)) {
      collect(child, input, found);
    }
  }
}

function name(call: ExpressionNode): string {
  return call.findDirectExpression(Expressions.MethodName)?.concatTokens().toUpperCase() ?? "";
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
