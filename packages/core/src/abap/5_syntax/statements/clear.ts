import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TableType} from "../../types/basic";
import {TypeUtils} from "../_type_utils";

export class Clear implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    // without a Source, the token NULL belongs to the addition WITH NULL
    const withNull = node.findDirectTokenByText("NULL");
    if (withNull && input.scope.isAnyOO()) {
      input.issues.push(syntaxIssue(input, withNull, "CLEAR WITH NULL is not allowed in the OO context"));
      return;
    }

    for (const t of node.findDirectExpressions(Expressions.Target)) {
      const inline = t.findDirectExpression(Expressions.InlineData) ?? t.findDirectExpression(Expressions.InlineFS);
      if (inline) {
        const message = `Inline declaration "${inline.concatTokens()}" not possible in CLEAR`;
        input.issues.push(syntaxIssue(input, inline.getFirstToken(), message));
        return;
      }
      let type = Target.runSyntax(t, input);
      // without brackets, the name of a table with a header line is the header line
      if (type instanceof TableType && type.isWithHeader() && t.concatTokens().endsWith("[]") === false) {
        type = type.getRowType();
      }
      if (withNull && type !== undefined && TypeUtils.isDeep(type)) {
        const message = `CLEAR WITH NULL needs a flat data object, "${t.concatTokens()}" is deep`;
        input.issues.push(syntaxIssue(input, t.getFirstToken(), message));
      }
    }

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

  }
}