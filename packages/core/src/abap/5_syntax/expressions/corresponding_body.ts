import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput} from "../_syntax_input";

export class CorrespondingBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined): AbstractType | undefined {

    if (node === undefined) {
      return targetType;
    }

    const base = node.findDirectExpression(Expressions.CorrespondingBodyBase)?.findDirectExpression(Expressions.Source);
    if (base) {
      checkParenthesizedOperand(base, input);
      Source.runSyntax(base, input, targetType);
    }

    let type: AbstractType | undefined = undefined;
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
      if (type === undefined) {
        type = Source.runSyntax(s, input);
      } else {
        Source.runSyntax(s, input);
      }
    }

    CorrespondingBody.mappingDefaults(node.findDirectExpression(Expressions.CorrespondingBodyMapping), input);

    return targetType ? targetType : type;
  }

  /** the DEFAULT values of the mapping rules, "MAPPING t1 = DEFAULT val" */
  private static mappingDefaults(mapping: ExpressionNode | undefined, input: SyntaxInput): void {
    for (const child of mapping?.getChildren() || []) {
      if (child.get() instanceof Expressions.Source) {
        Source.runSyntax(child as ExpressionNode, input);
      } else if (child.get() instanceof Expressions.CorrespondingBodyMapping) {
        CorrespondingBody.mappingDefaults(child as ExpressionNode, input);
      }
    }
  }
}