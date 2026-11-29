import * as Expressions from "../abap/2_statements/expressions";
import * as Tokens from "../abap/1_lexer/tokens";
import {ExpressionNode} from "../abap/nodes";
import {countLeadingNot} from "../abap/5_syntax/_key_compare";

export interface IComparison {
  /** an odd number of leading NOT */
  negated: boolean;
  left: ExpressionNode;
  /** upper case, without blanks, e.g. "=", "NE" or "<>" */
  operator: string;
  right: ExpressionNode;
}

/** A Compare of two operands with a comparison operator, "a = b", "NOT a NE b" etc., else undefined */
export function splitComparison(compare: ExpressionNode): IComparison | undefined {
  const nots = countLeadingNot(compare);
  const rest = compare.getChildren().slice(nots);
  if (rest.length !== 3
      || !(rest[0] instanceof ExpressionNode) || !(rest[0].get() instanceof Expressions.Source)
      || !(rest[1] instanceof ExpressionNode) || !(rest[1].get() instanceof Expressions.CompareOperator)
      || !(rest[2] instanceof ExpressionNode) || !(rest[2].get() instanceof Expressions.Source)) {
    return undefined;
  }
  return {
    negated: nots % 2 === 1,
    left: rest[0],
    operator: rest[1].concatTokens().toUpperCase().replace(/ /g, ""),
    right: rest[2],
  };
}

/** The node calls a method or creates an object, so two evaluations can give different values */
export function hasCall(node: ExpressionNode): boolean {
  return node.findFirstExpression(Expressions.MethodCall) !== undefined
    || node.findFirstExpression(Expressions.MethodCallChain) !== undefined
    || node.findFirstExpression(Expressions.NewObject) !== undefined;
}

/** The tokens of the node joined by blanks, in upper case except for literals and string templates */
export function normalizedTokens(node: ExpressionNode): string {
  return node.getAllTokens().map(token => {
    if (token instanceof Tokens.StringToken
        || token instanceof Tokens.StringTemplate
        || token instanceof Tokens.StringTemplateBegin
        || token instanceof Tokens.StringTemplateMiddle
        || token instanceof Tokens.StringTemplateEnd) {
      return token.getStr();
    }
    return token.getStr().toUpperCase();
  }).join(" ");
}
