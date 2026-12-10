import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {RaiseMessage} from "../_raise_message";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {VoidType} from "../../types/basic";
import {Let} from "./let";

export class SwitchBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType?: AbstractType): AbstractType | undefined {
    if (node === undefined) {
      return;
    }

    RaiseMessage.checkThrows(node, input);

    // the LET bindings are visible in the operand and in the results
    const scoped = Let.runSyntax(node.findDirectExpression(Expressions.Let), input);

    const thenSource = node.findExpressionAfterToken("THEN");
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
    const type = Source.runSyntax(thenSource, input, targetType);

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      if (s === thenSource) {
        continue;
      }
      Source.runSyntax(s, input, targetType ?? type);
    }

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    return type;
  }
}
