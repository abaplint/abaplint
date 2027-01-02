import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

/** ADD, also SUBTRACT, MULTIPLY and DIVIDE */
export class Add implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    // the operands are data objects, "tab[ 1 ]" is not one
    if (node.findFirstExpression(Expressions.TableExpression) !== undefined) {
      const message = node.getFirstToken().getStr().toUpperCase() + " with table expression not possible";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    // both operands are converted into numbers, a reference or a utclong cannot be
    for (const s of node.findDirectExpressionsMulti([Expressions.SimpleSource3, Expressions.Source])) {
      const type = Source.runSyntax(s, input);
      if (Source.reportNonNumericOperand(type, s, input)) {
        return;
      }
    }

    for (const t of node.findDirectExpressions(Expressions.Target)) {
      const type = Target.runSyntax(t, input);
      if (Source.reportNonNumericOperand(type, t, input)) {
        return;
      }
    }

  }
}