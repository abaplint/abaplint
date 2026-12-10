import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {TypeUtils} from "../_type_utils";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

/** "OVERLAY text1 WITH text2 [ONLY mask]." text1, text2 and mask are character-like */
export class Overlay implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const utils = new TypeUtils(input.scope);

    for (const s of node.findDirectExpressions(Expressions.Source)) {
      const type = Source.runSyntax(s, input);
      if (utils.isCharLike(type) === false) {
        const message = "Overlay, " + s.concatTokens() + " not char like";
        input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
        return;
      }
    }

    const target = node.findDirectExpression(Expressions.Target);
    if (target === undefined) {
      const message = "Overlay, Target not found";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }
    const type = Target.runSyntax(target, input);
    if (utils.isCharLike(type) === false) {
      const message = "Overlay, Target not char like";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }
  }
}
