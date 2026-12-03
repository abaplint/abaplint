import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {RaiseMessage} from "../_raise_message";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {VoidType} from "../../types/basic";

export class SwitchBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType?: AbstractType): AbstractType | undefined {
    if (node === undefined) {
      return;
    }

    RaiseMessage.checkThrows(node, input);


    const thenSource = node.findExpressionAfterToken("THEN");
    if (!(thenSource?.get() instanceof Expressions.Source)) {
      const message = "SwitchBody, unexpected";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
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

    return type;
  }
}
