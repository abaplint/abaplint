import * as Expressions from "../abap/2_statements/expressions";
import {ExpressionNode} from "../abap/nodes";

function normalize(node: ExpressionNode): string {
  return node.concatTokens().toUpperCase().replace(/\s+/g, " ");
}

function hasOperator(cond: ExpressionNode, operators: string[]): boolean {
  return cond.getChildren().some(c => operators.includes(c.concatTokens().toUpperCase()));
}

/** cond is true only if name is not initial: "name IS NOT INITIAL" or "lines( name ) > 0", possibly combined with AND,
 * name in upper case */
export function condImpliesNotInitial(cond: ExpressionNode, name: string): boolean {
  if (hasOperator(cond, ["OR", "EQUIV"])) {
    return false;
  }
  for (const child of cond.getChildren()) {
    if (child instanceof ExpressionNode && child.get() instanceof Expressions.Compare) {
      if ([`${name} IS NOT INITIAL`, `NOT ${name} IS INITIAL`,
        `LINES( ${name} ) > 0`, `LINES( ${name} ) GT 0`, `LINES( ${name} ) <> 0`, `LINES( ${name} ) NE 0`,
        `LINES( ${name} ) >= 1`, `LINES( ${name} ) GE 1`].includes(normalize(child))) {
        return true;
      }
    } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.CondSub
        && child.getFirstToken().getStr().toUpperCase() !== "NOT") {
      const sub = child.findDirectExpression(Expressions.Cond);
      if (sub && condImpliesNotInitial(sub, name)) {
        return true;
      }
    }
  }
  return false;
}

/** cond is false only if name is not initial: "name IS INITIAL" or "lines( name ) = 0", possibly combined with OR,
 * name in upper case */
export function negationImpliesNotInitial(cond: ExpressionNode, name: string): boolean {
  if (hasOperator(cond, ["AND", "EQUIV"])) {
    return false;
  }
  return cond.getChildren().some(c => c instanceof ExpressionNode && c.get() instanceof Expressions.Compare
    && [`${name} IS INITIAL`, `NOT ${name} IS NOT INITIAL`,
      `LINES( ${name} ) = 0`, `LINES( ${name} ) EQ 0`, `LINES( ${name} ) < 1`, `LINES( ${name} ) LT 1`]
      .includes(normalize(c)));
}
