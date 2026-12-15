import * as Expressions from "../2_statements/expressions";
import {StatementNode} from "../nodes";

/** true if USING KEY names a key other than the primary key, or a dynamic one */
export function usesSecondaryKey(node: StatementNode): boolean {
  if (node.findDirectTokenByText("USING") === undefined) {
    return false;
  }
  const keyName = node.findExpressionAfterToken("KEY");
  return !(keyName?.get() instanceof Expressions.SimpleName)
    || keyName.concatTokens().toUpperCase() !== "PRIMARY_KEY";
}
