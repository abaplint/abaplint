import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class OnChange implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    // the fields are only read here
    for (const t of node.findAllExpressions(Expressions.Target)) {
      Target.runSyntax(t, input, "all");
    }
  }
}
