import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {ReferenceType} from "./_reference";
import {SyntaxInput} from "./_syntax_input";

/** Adds references to the variables in the node, for statements that have no syntax check of their own.
 * Nothing is reported, a name that is not a variable is skipped */
export function readVariables(node: StatementNode | ExpressionNode, input: SyntaxInput): void {
  for (const child of node.getChildren()) {
    if (!(child instanceof ExpressionNode)) {
      continue;
    }
    const type = child.get();
    if (type instanceof Expressions.TargetField || type instanceof Expressions.TargetFieldSymbol) {
      addReference(child, ReferenceType.DataWriteReference, input);
    } else if (type instanceof Expressions.SourceField
        || type instanceof Expressions.SourceFieldSymbol
        || type instanceof Expressions.FieldSub) {
      addReference(child, ReferenceType.DataReadReference, input);
    } else {
      readVariables(child, input);
    }
  }
}

/** the variable of that name, if there is one */
export function addReference(name: ExpressionNode, type: ReferenceType, input: SyntaxInput): void {
  const token = name.getFirstToken();
  const found = input.scope.findVariable(token.getStr());
  if (found) {
    input.scope.addReference(token, found, type, input.filename);
  }
}
