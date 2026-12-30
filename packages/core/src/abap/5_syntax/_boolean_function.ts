import {ExpressionNode, TokenNode} from "../nodes";

/** The name of the function when the source is only "boolc( a = b )" or "xsdbool( a = b )", not when it is the operand
 * of a longer expression */
export function booleanFunction(source: ExpressionNode | undefined): "BOOLC" | "XSDBOOL" | undefined {
  const first = source?.getFirstChild();
  if (source?.getChildren().length !== 4 || !(first instanceof TokenNode)) {
    return undefined;
  }
  const name = first.concatTokens().toUpperCase();
  return name === "BOOLC" || name === "XSDBOOL" ? name : undefined;
}
