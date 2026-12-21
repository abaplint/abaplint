import {ExpressionNode, TokenNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {Target} from "./target";
import {SyntaxInput} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";

export class ReduceNext {
  public static runSyntax(node: ExpressionNode | undefined, input: SyntaxInput): void {
    if (node === undefined) {
      return;
    }

    const types = new Map<ExpressionNode, AbstractType | undefined>();

    // "NEXT x = COND #( ... )", like an assignment the source takes the type of its target
    let targetType: AbstractType | undefined = undefined;
    for (const child of node.getChildren()) {
      if (!(child instanceof ExpressionNode)) {
        continue;
      } else if (child.get() instanceof Expressions.SimpleTarget) {
        targetType = Target.runSyntax(child, input);
        types.set(child, targetType);
      } else if (child.get() instanceof Expressions.Source) {
        checkParenthesizedOperand(child, input);
        types.set(child, Source.runSyntax(child, input, targetType));
        targetType = undefined;
      }
    }

    this.checkCalculations(node, types, input);
  }

  // "NEXT x += y", the operators "+=", "-=", "*=" and "/=" calculate with the target and the source
  private static checkCalculations(node: ExpressionNode, types: Map<ExpressionNode, AbstractType | undefined>,
                                   input: SyntaxInput) {
    let target: ExpressionNode | undefined = undefined;
    let operator = "";
    for (const child of node.getChildren()) {
      if (child instanceof TokenNode) {
        operator += child.concatTokens();
      } else if (child.get() instanceof Expressions.SimpleTarget) {
        target = child;
        operator = "";
      } else if (target && /^[-+*\/]=$/.test(operator)
          && (Source.reportNonNumericOperand(types.get(target), target, input)
            || Source.reportNonNumericOperand(types.get(child), child, input))) {
        return;
      }
    }
  }
}