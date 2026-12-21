import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../nodes";
import {DataReference} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {InlineData} from "./expressions/inline_data";
import {Target} from "./expressions/target";
import {SyntaxInput} from "./_syntax_input";
import {checkDataReferenceTyping} from "./_typing_check";

/** The target behind REFERENCE INTO, "APPEND 1 TO tab REFERENCE INTO ref", of APPEND, INSERT, COLLECT and MODIFY */
export function referenceIntoTarget(node: StatementNode): ExpressionNode | undefined {
  const children = node.getChildren();
  for (let i = 2; i < children.length; i++) {
    const c = children[i];
    if (c instanceof ExpressionNode
        && children[i - 1] instanceof TokenNode && children[i - 1].concatTokens().toUpperCase() === "INTO"
        && children[i - 2] instanceof TokenNode && children[i - 2].concatTokens().toUpperCase() === "REFERENCE") {
      return c;
    }
  }
  return undefined;
}

/** REFERENCE INTO target: an inline declaration, "REFERENCE INTO DATA(ref)", is a reference to the row type,
 * any other target is resolved as a target, its static type must fit a reference to the row of the table,
 * tableRowType, which defaults to rowType */
export function referenceInto(target: ExpressionNode, rowType: AbstractType | undefined, input: SyntaxInput,
                              tableRowType = rowType): void {
  const inline = target.findDirectExpression(Expressions.InlineData);
  if (inline) {
    InlineData.runSyntax(inline, input, rowType ? new DataReference(rowType) : undefined);
  } else {
    const targetType = Target.runSyntax(target, input);
    if (tableRowType !== undefined) {
      checkDataReferenceTyping(target, new DataReference(tableRowType), targetType, input);
    }
  }
}
