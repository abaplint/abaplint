import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Select} from "../expressions/select";
import {SQLHostVariables} from "../expressions/sql_host_variables";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class WithLoop implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    for (const c of node.findDirectExpressions(Expressions.SelectCTE)) {
      SQLHostVariables.runSyntax(c, input, Expressions.Select);
    }
    for (const s of node.findAllExpressions(Expressions.Select)) {
      Select.runSyntax(s, input);
    }
  }
}