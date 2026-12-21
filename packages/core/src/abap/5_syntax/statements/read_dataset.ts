import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {InlineData} from "../expressions/inline_data";
import {IntegerType} from "../../types/basic";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

export class ReadDataset implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    // the addition is known from the token in front of the target: INTO, or LENGTH of ACTUAL LENGTH and LENGTH
    const children = node.getChildren();
    for (let i = 1; i < children.length; i++) {
      const child = children[i];
      if (!(child instanceof ExpressionNode) || !(child.get() instanceof Expressions.Target)) {
        continue;
      }
      const inline = child.findDirectExpression(Expressions.InlineData) ?? child.findDirectExpression(Expressions.InlineFS);
      const addition = children[i - 1].concatTokens().toUpperCase();
      if (inline && addition === "INTO") {
        const message = `Inline declaration "${inline.concatTokens()}" not possible in READ DATASET INTO`;
        input.issues.push(syntaxIssue(input, inline.getFirstToken(), message));
        return;
      } else if (inline?.get() instanceof Expressions.InlineData) {
        InlineData.runSyntax(inline, input, IntegerType.get());
      } else {
        Target.runSyntax(child, input);
      }
    }

  }
}
