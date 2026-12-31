import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeUtils} from "../_type_utils";
import {ComponentChain} from "./component_chain";
import {Dynamic} from "./dynamic";
import {Source} from "./source";
import {StructureType} from "../../types/basic/structure_type";

export class ComponentCompareSimple {

  public static runSyntax(node: ExpressionNode, input: SyntaxInput, rowType: AbstractType): void {
    let targetType: AbstractType | undefined = undefined;
    let tableLineSubstring = false;
    for (const c of node.getChildren()) {
      if (c instanceof ExpressionNode) {
        if (c.get() instanceof Expressions.ComponentChainSimple) {
          targetType = ComponentChain.runSyntax(rowType, c, input);
          tableLineSubstring = this.isTableLineSubstring(c);
        } else if (c.get() instanceof Expressions.Dynamic) {
          Dynamic.runSyntax(c, input);
          targetType = undefined;
        } else if (c.get() instanceof Expressions.Source
            || c.get() instanceof Expressions.SimpleSource4
            || c.get() instanceof Expressions.SimpleSource2) {
          const sourceType = Source.runSyntax(c, input, targetType);
          const structureSubstring = tableLineSubstring
            && sourceType instanceof StructureType
            && this.hasSubstring(c);
          if (targetType && new TypeUtils(input.scope).isAssignable(sourceType, targetType) === false
              && structureSubstring === false) {
            const message = "ComponentCompareSimple, incompatible types";
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return;
          }
        } else {
          const message = "ComponentCompareSimple, unexpected node";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      }
    }
  }

  private static isTableLineSubstring(node: ExpressionNode): boolean {
    const names = node.findDirectExpressions(Expressions.ComponentName);
    return names.length === 1
      && names[0].concatTokens().toUpperCase() === "TABLE_LINE"
      && (node.findDirectExpression(Expressions.FieldOffset) !== undefined
        || node.findDirectExpression(Expressions.FieldLength) !== undefined);
  }

  private static hasSubstring(node: ExpressionNode): boolean {
    return node.findFirstExpression(Expressions.FieldOffset) !== undefined
      || node.findFirstExpression(Expressions.FieldLength) !== undefined;
  }

}
