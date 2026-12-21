import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {InlineData} from "../expressions/inline_data";
import {IntegerType, VoidType} from "../../types/basic";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";

export class GetDataset implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    // the dataset name in front of the additions is read, not written, it is not checked as a target
    for (const addition of ["POSITION", "ATTRIBUTES"]) {
      const target = node.findExpressionAfterToken(addition);
      if (!(target?.get() instanceof Expressions.Target)) {
        continue;
      }
      const inline = target.findDirectExpression(Expressions.InlineData);
      if (inline) {
        // ATTRIBUTES is typed dset_attributes from type pool DSET
        InlineData.runSyntax(inline, input, addition === "POSITION" ? IntegerType.get() : VoidType.get("DSET_ATTRIBUTES"));
      } else {
        Target.runSyntax(target, input);
      }
    }

  }
}
