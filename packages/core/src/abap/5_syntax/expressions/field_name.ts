import {ExpressionNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";

export class FieldName {
  /** references the variable with that name, a name that is not a variable is not reported, it can stand for something else */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, type: ReferenceType): void {
    const token = node.getFirstToken();
    const found = input.scope.findVariable(token.getStr());
    if (found) {
      input.scope.addReference(token, found, type, input.filename);
    }
  }
}
