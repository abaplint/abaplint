import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput} from "../_syntax_input";
import {CorrespondingLookup} from "../_corresponding_lookup";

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

    const types: (AbstractType | undefined)[] = [];
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
      types.push(Source.runSyntax(s, input));
    }
    CorrespondingBody.mappingDefaults(node.findDirectExpression(Expressions.CorrespondingBodyMapping), input);

    if (node.findDirectTokenByText("FROM") !== undefined && types.length === 2) {
      new CorrespondingLookup(node, input).check(types[0], types[1], targetType);
    }

    return targetType ? targetType : types.find(t => t !== undefined);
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