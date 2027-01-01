import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {Dynamic} from "./dynamic";
import {FieldChain} from "./field_chain";
import {Source} from "./source";

export class SQLHostVariables {

  /** the host variables and the names in parentheses of a select that is not checked itself, the common table expression
   * of WITH and the select behind UNION, and of MERGE. Expressions of the type "checked" are skipped, they are checked elsewhere */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, checked?: new () => Expressions.Select | Expressions.SQLCompare): void {
    let host = false;
    for (const child of node.getChildren()) {
      const type = child.get();
      if (!(child instanceof ExpressionNode)) {
        // "@name" or "@( expression )"
        const token = child.concatTokens();
        host = token === "@" || (host && token === "(");
        continue;
      } else if (checked !== undefined && type instanceof checked) {
        // skip
      } else if (type instanceof Expressions.Dynamic) {
        Dynamic.runSyntax(child, input, true);
      } else if (host && type instanceof Expressions.SimpleFieldChain2) {
        FieldChain.runSyntax(child, input, ReferenceType.DataReadReference);
      } else if (host) {
        Source.runSyntax(child, input);
      } else {
        this.runSyntax(child, input, checked);
      }
      host = false;
    }
  }

}
