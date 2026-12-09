import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {Release, releaseAtLeast} from "../../../version";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

/** before 7.40 SP02 a functional method call passes importing parameters only, a method with RETURNING has
 * no EXPORTING nor CHANGING parameters: "x = m( IMPORTING e = y )" and "x = m( CHANGING c = y )" */
export function checkFunctionalCallParameters(chain: ExpressionNode, input: SyntaxInput): void {
  if (input.scope.getOpenABAP() || releaseAtLeast(input.scope.getRelease(), Release.v740sp02)) {
    return;
  }
  for (const call of chain.findDirectExpressions(Expressions.MethodCall)) {
    const parameters = call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.MethodParameters);
    if (parameters === undefined) {
      continue;
    }
    for (const keyword of ["IMPORTING", "CHANGING"]) {
      const token = parameters.findDirectTokenByText(keyword);
      if (token !== undefined) {
        const message = "A functional method call cannot pass " + keyword + " parameters before 7.40 SP02";
        input.issues.push(syntaxIssue(input, token, message));
        break;
      }
    }
  }
}
