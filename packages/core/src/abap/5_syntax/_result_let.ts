import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {Let} from "./expressions/let";
import {SyntaxInput} from "./_syntax_input";

/** The LET expressions in front of the results of a COND or SWITCH body, behind THEN and ELSE, keyed by
 *  the result they belong to. The LET expression in front of the whole body is not included. */
export function resultLets(body: ExpressionNode): Map<ExpressionNode, ExpressionNode> {
  const ret = new Map<ExpressionNode, ExpressionNode>();
  const children = body.getChildren();
  for (let i = 1; i < children.length - 1; i++) {
    const c = children[i];
    const next = children[i + 1];
    if (c instanceof ExpressionNode && c.get() instanceof Expressions.Let && next instanceof ExpressionNode) {
      ret.set(next, c);
    }
  }
  return ret;
}

/** runs the result with the helper fields of its LET expression, they are visible only in that result */
export function runResult<T>(result: ExpressionNode, lets: Map<ExpressionNode, ExpressionNode>,
                             input: SyntaxInput, run: () => T): T {
  const scoped = Let.runSyntax(lets.get(result), input);
  const ret = run();
  if (scoped === true) {
    input.scope.pop(result.getLastToken().getEnd());
  }
  return ret;
}
