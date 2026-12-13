import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../../nodes";
import {Source} from "../expressions/source";
import {FSTarget} from "../expressions/fstarget";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";
import {InlineData} from "../expressions/inline_data";
import {DataReference, TableType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";

export class Collect implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const source = node.findDirectExpression(Expressions.Source);
    if (source) {
      Source.runSyntax(source, input);
    }

    const reference = Collect.referenceTarget(node);
    let tableType: AbstractType | undefined = undefined;
    const target = node.findDirectExpression(Expressions.Target);
    if (target && target !== reference) {
      tableType = Target.runSyntax(target, input);
    }

    if (reference) {
      if (reference.findDirectExpression(Expressions.InlineData)) {
        const rowType = tableType instanceof TableType ? tableType.getRowType() : tableType;
        InlineData.runSyntax(reference, input, rowType ? new DataReference(rowType) : undefined);
      } else {
        Target.runSyntax(reference, input);
      }
    }

    const fs = node.findDirectExpression(Expressions.FSTarget);
    if (fs) {
      FSTarget.runSyntax(fs, input, undefined);
    }
  }

  /** The target behind REFERENCE INTO */
  private static referenceTarget(node: StatementNode): ExpressionNode | undefined {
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
}