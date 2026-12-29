import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {FieldName} from "../expressions/field_name";
import {Source} from "../expressions/source";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class SetProperty implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    // the name of the property
    for (const f of node.findDirectExpressions(Expressions.Field)) {
      FieldName.runSyntax(f, input, ReferenceType.DataReadReference);
    }

    for (const s of node.findAllExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }
  }
}
