import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {FieldName} from "../expressions/field_name";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class Provide implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const s of node.findDirectExpressions(Expressions.SimpleSource3)) {
      Source.runSyntax(s, input);
    }

    for (const t of node.findAllExpressions(Expressions.Target)) {
      Target.runSyntax(t, input);
    }

    // VALID and BOUNDS
    for (const f of node.findDirectExpressions(Expressions.Field)) {
      FieldName.runSyntax(f, input, ReferenceType.DataWriteReference);
    }

    // the condition compares components, a name can be a variable or a component
    for (const c of node.findDirectExpressions(Expressions.Cond)) {
      for (const f of c.findAllExpressions(Expressions.SourceField)) {
        FieldName.runSyntax(f, input, ReferenceType.DataReadReference);
      }
    }
  }
}
