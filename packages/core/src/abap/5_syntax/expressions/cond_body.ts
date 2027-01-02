import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {Let} from "./let";
import {Throw} from "./throw";
import {Cond} from "./cond";
import {NewObject} from "./new_object";
import {VoidType} from "../../types/basic";
import {inferredType} from "./_substring";
import {AbstractType} from "../../types/basic/_abstract_type";
import {RaiseMessage} from "../_raise_message";
import {CheckSyntaxKey, SyntaxInput} from "../_syntax_input";
import {resultLets, runResult} from "../_result_let";

export class CondBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined): AbstractType | undefined {

    if (node === undefined) {
      return undefined;
    }

    RaiseMessage.checkThrows(node, input);

    const children = node.getChildren();

    let scoped = false;
    const first = children[0];
    if (first instanceof ExpressionNode && first.get() instanceof Expressions.Let) {
      scoped = Let.runSyntax(first, input);
    }

    const lets = resultLets(node);

    for (const s of node.findDirectExpressions(Expressions.Cond)) {
      Cond.runSyntax(s, input, true);
    }

    // the results after THEN and ELSE, possibly behind a LET expression
    for (let i = 1; i < children.length; i++) {
      const before = children[i - 1].concatTokens().toUpperCase();
      if (before === "THEN" || before === "ELSE") {
        const c = children[i];
        const result = c instanceof ExpressionNode && c.get() instanceof Expressions.Let ? children[i + 1] : c;
        if (result !== undefined) {
          checkParenthesizedOperand(result, input);
        }
      }
    }

    let type: AbstractType | undefined = undefined;
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      runResult(s, lets, input, () => {
        if (type === undefined) {
          type = NewObject.reportWithoutTarget(s, targetType, input)
            ? VoidType.get(CheckSyntaxKey) : inferredType(Source.runSyntax(s, input, targetType), s);
        } else {
          Source.runSyntax(s, input, targetType ?? type);
        }
      });
    }

    // the helper fields in front of a THROW are visible in its parameters
    for (const t of node.findDirectExpressions(Expressions.Throw)) {
      runResult(t, lets, input, () => Throw.runSyntax(t, input));
    }

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    return type;
  }
}
