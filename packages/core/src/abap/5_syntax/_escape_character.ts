import {ExpressionNode} from "../nodes";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";

/** the escape character "!" is not possible in front of an offset or length, "c+!off(!len)", or of a name in parentheses
 * in most statements, "ASSIGN (!name) TO <fs>". Call it for a name in one of these positions */
export function checkNotEscaped(name: ExpressionNode, input: SyntaxInput): void {
  if (name.getFirstToken().getStr().startsWith("!")) {
    const message = `The escape character is not possible here, "${name.concatTokens()}"`;
    input.issues.push(syntaxIssue(input, name.getFirstToken(), message));
  }
}
