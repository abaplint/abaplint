import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeUtils} from "../_type_utils";
import {TableType} from "../../types/basic";

// HIDE stores the field in the hide area of the list line, deep fields are not possible
export class Hide implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const source = node.findDirectExpression(Expressions.Source);
    if (source === undefined) {
      return;
    }

    let type = Source.runSyntax(source, input);
    if (type instanceof TableType && type.isWithHeader()) {
      // table with header line without [] is the header line
      const chain = source.findDirectExpression(Expressions.FieldChain);
      const last = chain?.getLastChild();
      if (chain !== undefined && !(last?.get() instanceof Expressions.TableBody)) {
        type = type.getRowType();
      }
    }
    if (type !== undefined && TypeUtils.isDeep(type)) {
      const message = `"${source.concatTokens()}" cannot be a table, a reference, a string, or contain any of these objects`;
      input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    }
  }
}
