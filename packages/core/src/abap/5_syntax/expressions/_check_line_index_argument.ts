import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../nodes";
import {BuiltInCall} from "../_builtin_call";
import {BuiltInMethod} from "../_builtin";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";

/** line_index( ) searches a row by key, "line_index( itab[ foo = 1 ] )", it does not take an index read,
 * "line_index( itab[ 1 ] )" or "line_index( itab[ KEY name INDEX 1 ] )". Only the last table expression
 * counts, "line_index( itab[ 1 ]-rows[ foo = 1 ] )" is fine, and so is an index read in line_exists( ) */
export function checkLineIndexArgument(call: ExpressionNode, method: BuiltInMethod, input: SyntaxInput): void {
  if (method.getName().toUpperCase() !== "LINE_INDEX") {
    return;
  }
  const table = lastTableExpression(BuiltInCall.unnamedArgument(call));
  if (table === undefined || isIndexRead(table) === false) {
    return;
  }
  const message = "line_index( ) requires a table expression with a key, not an index";
  input.issues.push(syntaxIssue(input, table.getFirstToken(), message));
}

// the table expression the argument ends with
function lastTableExpression(argument: ExpressionNode | undefined): ExpressionNode | undefined {
  let node: ExpressionNode | TokenNode | undefined = argument;
  while (node instanceof ExpressionNode && !(node.get() instanceof Expressions.TableExpression)) {
    const children: readonly (ExpressionNode | TokenNode)[] = node.getChildren();
    node = children[children.length - 1];
  }
  return node instanceof ExpressionNode ? node : undefined;
}

function isIndexRead(table: ExpressionNode): boolean {
  // without the brackets
  const children = table.getChildren().slice(1, -1);
  if (children.length === 1) {
    return children[0].get() instanceof Expressions.Source;
  }
  // "KEY name INDEX 1", a component named index is an expression and not a token
  return children.some(c => c instanceof TokenNode && c.concatTokens().toUpperCase() === "INDEX");
}
