import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {Release, releaseAtLeast} from "../../../version";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

/** before 7.40 SP02 a functional method call passes importing parameters only, a method with RETURNING has
 * no EXPORTING nor CHANGING parameters: "x = m( IMPORTING e = y )" and "x = m( CHANGING c = y )"
 *
 * from 7.40 SP02 on it can, but an inline declaration is not possible there, only in the same parameters of
 * a standalone call: "x = m( IMPORTING e = DATA(y) )" does not compile, "m( IMPORTING e = DATA(y) )." does */
export function checkFunctionalCallParameters(chain: ExpressionNode, input: SyntaxInput): void {
  const before740 = input.scope.getOpenABAP() === false && releaseAtLeast(input.scope.getRelease(), Release.v740sp02) === false;
  for (const call of chain.findDirectExpressions(Expressions.MethodCall)) {
    const parameters = call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.MethodParameters);
    if (parameters === undefined) {
      continue;
    }
    if (before740) {
      for (const keyword of ["IMPORTING", "CHANGING"]) {
        const token = parameters.findDirectTokenByText(keyword);
        if (token !== undefined) {
          const message = "A functional method call cannot pass " + keyword + " parameters before 7.40 SP02";
          input.issues.push(syntaxIssue(input, token, message));
          break;
        }
      }
      continue;
    }
    // CHANGING cannot be inlined anywhere, that is reported with the parameters
    const importing = parameters.findExpressionAfterToken("IMPORTING");
    if (importing !== undefined) {
      for (const target of importing.findAllExpressions(Expressions.Target)) {
        const inline = target.findDirectExpression(Expressions.InlineData) ?? target.findDirectExpression(Expressions.InlineFS);
        if (inline !== undefined) {
          const message = `The inline declaration "${inline.concatTokens().toUpperCase()}" is not possible in this position`;
          input.issues.push(syntaxIssue(input, inline.getFirstToken(), message));
          return;
        }
      }
    }
  }
}
