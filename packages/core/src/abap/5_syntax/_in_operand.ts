import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";

/** The operand behind [NOT] IN gives # no type, so # has to take it from the operands of the constructor expression:
 *  COND and SWITCH from their first result, EXACT and FILTER from their source, VALUE from BASE or a table expression.
 *  Returns the keyword of the constructor expression if this is not possible, eg. "VALUE" for "VALUE #( )" */
export function findUnderivableInOperand(source: ExpressionNode): string | undefined {
  const keyword = inferredKeyword(source);
  if (keyword === undefined) {
    return undefined;
  }

  switch (keyword) {
    case "CONV":
    case "CORRESPONDING":
    case "REDUCE":
      return keyword;
    case "VALUE":
      return isDerivableValue(source) ? undefined : keyword;
    case "COND":
      return isDerivableResult(source.findDirectExpression(Expressions.CondBody)) ? undefined : keyword;
    case "SWITCH":
      return isDerivableResult(source.findDirectExpression(Expressions.SwitchBody)) ? undefined : keyword;
    case "FILTER":
      return hasOwnType(source.findDirectExpression(Expressions.FilterBody)?.findDirectExpression(Expressions.Source))
        ? undefined : keyword;
    case "EXACT":
      return isDerivableExact(source) ? undefined : keyword;
    default:
      // REF is a reference in any case, which is another error
      return undefined;
  }
}

/** "VALUE" for "VALUE #( ... )", undefined if the source does not start with a constructor expression with # */
function inferredKeyword(source: ExpressionNode): string | undefined {
  const first = source.getFirstChild();
  if (first instanceof TokenNode && source.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#") {
    return first.getFirstToken().getStr().toUpperCase();
  }
  return undefined;
}

/** false for a constructor expression with #, "CORRESPONDING #( ... )" */
export function hasOwnType(source: ExpressionNode | undefined): boolean {
  return source === undefined || inferredKeyword(source) === undefined;
}

/** "VALUE #( BASE itab ... )" and "VALUE #( itabs[ 1 ] OPTIONAL )", but not behind LET */
function isDerivableValue(source: ExpressionNode): boolean {
  const body = source.findDirectExpression(Expressions.ValueBody);
  if (body === undefined || body.findDirectExpression(Expressions.Let) !== undefined) {
    return false;
  }
  const base = body.findDirectExpression(Expressions.ValueBase);
  if (base !== undefined) {
    return hasOwnType(base.findDirectExpression(Expressions.Source));
  }
  const single = body.getFirstChild();
  return single instanceof ExpressionNode
    && single.get() instanceof Expressions.Source
    && hasOwnType(single)
    && single.findFirstExpression(Expressions.TableExpression) !== undefined;
}

/** the first result of COND or SWITCH decides, THROW has no type */
function isDerivableResult(body: ExpressionNode | undefined): boolean {
  let result = body?.findExpressionAfterToken("THEN");
  if (body !== undefined && result?.get() instanceof Expressions.Let) {
    const children = body.getChildren();
    result = children[children.indexOf(result) + 1] as ExpressionNode | undefined;
  }
  return !(result?.get() instanceof Expressions.Throw) && hasOwnType(result);
}

/** EXACT passes the question on to its argument, where CONV of a data object and REDUCE have a type */
function isDerivableExact(source: ExpressionNode): boolean {
  const argument = source.findDirectExpression(Expressions.Source);
  if (argument === undefined) {
    return true;
  }
  switch (inferredKeyword(argument)) {
    case "COND":
    case "SWITCH":
      return false;
    case "REDUCE":
      return true;
    case "CONV":
    {
      const children = argument.findDirectExpression(Expressions.ConvBody)?.getChildren() || [];
      const operand = children[0] instanceof ExpressionNode ? children[0].getChildren() : [];
      return children.length === 1
        && operand.length === 1
        && operand[0].get() instanceof Expressions.FieldChain
        && (operand[0] as ExpressionNode).findFirstExpression(Expressions.TableExpression) === undefined;
    }
    default:
      return findUnderivableInOperand(argument) === undefined;
  }
}
