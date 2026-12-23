import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Dynamic} from "../expressions/dynamic";
import {FieldName} from "../expressions/field_name";
import {Source} from "../expressions/source";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class AssignLocalCopy implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    for (const s of node.findAllExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const d of node.findAllExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

    for (const f of node.findDirectExpressions(Expressions.TargetFieldSymbol)) {
      FieldName.runSyntax(f, input, ReferenceType.DataWriteReference);
    }
  }
}
