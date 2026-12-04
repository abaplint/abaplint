import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {StructureType, TableType} from "../../types/basic";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class EditorCall implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      const report = node.findDirectTokenByText("REPORT");
      if (report && s.concatTokens().toUpperCase() === "DISPLAY-MODE"
          && node.findDirectTokenByText("DISPLAY") === undefined) {
        const displayType = input.scope.findVariable("DISPLAY")?.getType();
        const structure = displayType instanceof TableType && displayType.isWithHeader() ? displayType.getRowType() : displayType;
        const table = input.scope.findVariable(report.getStr());
        if (table?.getType() instanceof TableType
            && !(structure instanceof StructureType && structure.getComponentByName("MODE"))) {
          input.scope.addReference(report, table, ReferenceType.DataReadReference, input.filename);
          continue;
        }
      }
      Source.runSyntax(s, input);
    }
    for (const t of node.findDirectExpressions(Expressions.Target)) {
      Target.runSyntax(t, input, false, [ReferenceType.DataReadReference, ReferenceType.DataWriteReference]);
    }

    for (const t of node.findDirectExpressions(Expressions.SimpleSource3)) {
      Source.runSyntax(t, input);
    }

  }
}
