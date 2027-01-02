import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {DatabaseTable} from "../expressions/database_table";
import {Dynamic} from "../expressions/dynamic";
import {SQLHostVariables} from "../expressions/sql_host_variables";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

export class MergeDatabase implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    // the target, and the tables of the source
    for (const t of node.findAllExpressions(Expressions.DatabaseTable)) {
      DatabaseTable.runSyntax(t, input);
    }

    const children = node.getChildren();
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!(child instanceof ExpressionNode) || child.get() instanceof Expressions.DatabaseTable) {
        continue;
      } else if (child.get() instanceof Expressions.Dynamic) {
        Dynamic.runSyntax(child, input, true);
      } else if (child.get() instanceof Expressions.SQLAsName) {
        // "USING @itab AS name", the other names are aliases
        if (children[i - 1]?.concatTokens() === "@") {
          this.internalTable(child, input);
        }
      } else {
        SQLHostVariables.runSyntax(child, input);
      }
    }
  }

  private internalTable(node: ExpressionNode, input: SyntaxInput): void {
    const token = node.getFirstToken();
    const found = input.scope.findVariable(token.getStr());
    if (found) {
      input.scope.addReference(token, found, ReferenceType.DataReadReference, input.filename);
    } else {
      input.issues.push(syntaxIssue(input, token, `"${token.getStr()}" not found, MERGE`));
    }
  }
}
