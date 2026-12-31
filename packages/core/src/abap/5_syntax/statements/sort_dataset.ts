import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Dynamic} from "../expressions/dynamic";
import {FieldName} from "../expressions/field_name";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class SortDataset implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    for (const d of node.findAllExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

    // the other names are fields of the field group HEADER
    for (const f of node.findDirectExpressions(Expressions.SourceFieldSymbol)) {
      FieldName.runSyntax(f, input, ReferenceType.DataReadReference);
    }
  }
}
