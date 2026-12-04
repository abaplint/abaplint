import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {InlineData} from "../expressions/inline_data";
import {CharacterType, IntegerType, StringType} from "../../types/basic";
import {Target} from "../expressions/target";
import {Source} from "../expressions/source";
import {FieldChain} from "../expressions/field_chain";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class Describe implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }
    for (const s of node.findDirectExpressions(Expressions.FieldChain)) {
      FieldChain.runSyntax(s, input, ReferenceType.DataReadReference);
    }

    for (const addition of ["LINES", "KIND", "OCCURS"]) {
      const target = node.findExpressionAfterToken(addition);
      if (target?.get() instanceof Expressions.Target) {
        const inline = target.findDirectExpression(Expressions.InlineData);
        if (inline) {
          InlineData.runSyntax(inline, input, addition === "KIND" ? new CharacterType(1) : IntegerType.get());
        } else {
          Target.runSyntax(target, input);
        }
      }
    }

    if (node.getChildren()[1]?.concatTokens().toUpperCase() === "FIELD") {
      this.describeField(node, input);
    }
  }

  // DESCRIBE FIELD, inline declarations are typed as given in the ABAP keyword documentation. The addition is
  // known from the last token in front of the target, "HELP-ID", "OUTPUT-LENGTH" and "EDIT MASK" are several tokens
  private describeField(node: StatementNode, input: SyntaxInput): void {
    const children = node.getChildren();
    for (let i = 1; i < children.length; i++) {
      const child = children[i];
      if (!(child instanceof ExpressionNode) || !(child.get() instanceof Expressions.Target)) {
        continue;
      }
      const inline = child.findDirectExpression(Expressions.InlineData);
      const addition = children[i - 1].concatTokens().toUpperCase();
      if (inline && addition === "TYPE") {
        InlineData.runSyntax(inline, input, new CharacterType(1));
      } else if (inline && (addition === "ID" || addition === "MASK")) {
        InlineData.runSyntax(inline, input, StringType.get());
      } else if (inline && ["LENGTH", "DECIMALS", "COMPONENTS"].includes(addition)) {
        InlineData.runSyntax(inline, input, IntegerType.get());
      } else {
        Target.runSyntax(child, input);
      }
    }
  }
}
