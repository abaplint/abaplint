import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {RaiseMessage} from "../_raise_message";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {VoidType} from "../../types/basic";
import {Let} from "./let";
import {resultLets, runResult} from "../_result_let";

export class SwitchBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType?: AbstractType): AbstractType | undefined {
    if (node === undefined) {
      return;
    }

    RaiseMessage.checkThrows(node, input);

    // the LET bindings in front of the body are visible in the operand and in the results
    const first = node.getFirstChild();
    const leading = first instanceof ExpressionNode && first.get() instanceof Expressions.Let ? first : undefined;
    const scoped = Let.runSyntax(leading, input);

    // the LET bindings in front of a result are visible only in that result
    const lets = resultLets(node);

    const afterThen = node.findExpressionAfterToken("THEN");
    const thenSource = afterThen?.get() instanceof Expressions.Let
      ? [...lets.entries()].find(([, l]) => l === afterThen)?.[0]
      : afterThen;
    if (!(thenSource?.get() instanceof Expressions.Source)) {
      const message = "SwitchBody, unexpected";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      if (scoped === true) {
        input.scope.pop(node.getLastToken().getEnd());
      }
      return VoidType.get(CheckSyntaxKey);
    }
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
    }
    const then = thenSource;
    const type = runResult(then, lets, input, () => Source.runSyntax(then, input, targetType));

    const operand = node.findDirectExpression(Expressions.Source);
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      if (s === thenSource) {
        continue;
      } else if (s === operand) {
        // the operand gives # no type, "SWITCH #( COND #( ... ) WHEN 5 THEN 1 )"
        Source.runSyntax(s, input);
        continue;
      }
      runResult(s, lets, input, () => Source.runSyntax(s, input, targetType ?? type));
    }

    // the helper fields in front of a THROW
    for (const t of node.findDirectExpressions(Expressions.Throw)) {
      runResult(t, lets, input, () => undefined);
    }

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    return type;
  }
}
