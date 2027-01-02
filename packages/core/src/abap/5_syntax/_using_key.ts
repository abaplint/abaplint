import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {Dynamic} from "./expressions/dynamic";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";

/** true if USING KEY names a key other than the primary key, or a dynamic one */
export function usesSecondaryKey(node: StatementNode): boolean {
  if (node.findDirectTokenByText("USING") === undefined) {
    return false;
  }
  const keyName = node.findExpressionAfterToken("KEY");
  return !(keyName?.get() instanceof Expressions.SimpleName)
    || keyName.concatTokens().toUpperCase() !== "PRIMARY_KEY";
}

/** the dynamic key names of a node, "USING KEY (name)" and "WITH [TABLE] KEY (name) COMPONENTS" */
export function findDynamicKeyNames(node: StatementNode | ExpressionNode): ExpressionNode[] {
  const ret: ExpressionNode[] = [];
  const children = node.getChildren();
  for (let i = 1; i < children.length; i++) {
    const child = children[i];
    if (child instanceof ExpressionNode
        && child.get() instanceof Expressions.Dynamic
        && children[i - 1].concatTokens().toUpperCase() === "KEY") {
      ret.push(child);
    }
  }
  return ret;
}

/** a dynamic key name is expected to be a character-like data object, of type c, n, d, t or string, or a flat
 * character-like structure; a literal is not checked. Returns false when an issue is reported */
export function checkDynamicKeyNames(node: StatementNode | ExpressionNode, input: SyntaxInput): boolean {
  let ok = true;
  for (const keyName of findDynamicKeyNames(node)) {
    const type = Dynamic.runSyntax(keyName, input);
    if (type !== undefined && new TypeUtils(input.scope).isCharLikeStrict(type) === false) {
      const name = keyName.findDirectExpression(Expressions.FieldChain)?.concatTokens() ?? keyName.concatTokens();
      const message = `"${name}" must be a character-like data object (data type C, N, D, T, or STRING)`;
      input.issues.push(syntaxIssue(input, keyName.getFirstToken(), message));
      ok = false;
    }
  }
  return ok;
}

/** the data objects in the other parentheses, eg. "WHERE (name)", "COMPARING (name)" and "TRANSPORTING (name)",
 * the key names are read in checkDynamicKeyNames */
export function readDynamicNames(node: StatementNode | ExpressionNode, input: SyntaxInput): void {
  const keyNames = findDynamicKeyNames(node);
  for (const name of node.findDirectExpressions(Expressions.Dynamic)) {
    if (keyNames.includes(name) === false) {
      Dynamic.runSyntax(name, input);
    }
  }
}
