import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {FieldName} from "../expressions/field_name";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class Local implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    for (const f of node.findDirectExpressions(Expressions.FieldSub)) {
      FieldName.runSyntax(f, input, ReferenceType.DataReadReference);
    }
  }
}
