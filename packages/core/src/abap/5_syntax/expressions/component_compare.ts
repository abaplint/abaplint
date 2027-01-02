import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {findUnderivableInOperand} from "../_in_operand";
import {addInstanceOfReference} from "../_instance_of";
import {checkOperandParentheses} from "../_parenthesized_operand";
import {ComponentChain} from "./component_chain";
import {ComponentName} from "./component_name";
import {Source} from "./source";

export type ComponentCompareTypes = {
  fieldType: AbstractType | undefined,
  /** the type of the last operand, a component of the row of rightType if given */
  sourceType: AbstractType | undefined,
};

export class ComponentCompare {

  public static runSyntax(
    node: ExpressionNode,
    input: SyntaxInput,
    leftType?: AbstractType,
    rightType?: AbstractType): ComponentCompareTypes {

    const chain = node.findDirectExpression(Expressions.ComponentChainSimple);
    if (chain === undefined) {
      const message = "ComponentCompare, chain not found";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return {fieldType: undefined, sourceType: undefined};
    }

    const fieldType = ComponentChain.runSyntax(leftType, chain, input);
    let sourceType: AbstractType | undefined = undefined;
    // the component gives the operand of IN no type, that is a ranges table
    const isIn = node.findDirectTokenByText("IN") !== undefined;

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      // unlike the bounds of BETWEEN in a logical expression, each operand is on its own
      checkOperandParentheses([s], input);
      const fieldChain = s.findDirectExpression(Expressions.FieldChain);
      const first = fieldChain?.getFirstChild();
      if (rightType && fieldChain && first) {
        sourceType = rightType;
        if (first.concatTokens().toUpperCase() !== "TABLE_LINE") {
          sourceType = ComponentName.runSyntax(sourceType, first, input);
        }
        sourceType = ComponentChain.runSyntax(sourceType, fieldChain, input);
      } else {
        sourceType = Source.runSyntax(s, input, isIn ? undefined : fieldType);
        const underivable = isIn ? findUnderivableInOperand(s) : undefined;
        if (underivable !== undefined) {
          const message = `No type can be derived for ${underivable} #( ) as the operand of IN`;
          input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
        }
      }
    }

    addInstanceOfReference(node, input);

    return {fieldType, sourceType};
  }

}
