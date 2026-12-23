import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";

/** The number of NOT in front of a relational expression or a parenthesized condition, "NOT NOT a = 1" gives 2 */
export function countLeadingNot(node: ExpressionNode): number {
  const children = node.getChildren();
  let count = 0;
  while (count < children.length
      && children[count] instanceof TokenNode
      && children[count].getFirstToken().getStr().toUpperCase() === "NOT") {
    count++;
  }
  return count;
}

/** True if a conjunct of the WHERE condition reachable through AND only, ie. not under OR, EQUIV or an odd number of NOT,
 *  compares the key component with = or IS INITIAL. Without such a comparison of its first component,
 *  a sorted key cannot be used to optimize the WHERE condition */
export function hasKeyCompare(cond: ExpressionNode, component: string): boolean {
  if (cond.findDirectTokenByText("OR") !== undefined || cond.findDirectTokenByText("EQUIV") !== undefined) {
    return false;
  }
  for (const child of cond.getChildren()) {
    if (!(child instanceof ExpressionNode) || countLeadingNot(child) % 2 === 1) {
      continue;
    }
    if (child.get() instanceof Expressions.ComponentCompare) {
      const concat = child.getChildren().slice(countLeadingNot(child))
        .map(c => c.concatTokens()).join(" ").toUpperCase().replace(/\s+/g, " ");
      if (concat.startsWith(component + " = ")
          || concat.startsWith(component + " EQ ")
          || concat === component + " IS INITIAL") {
        return true;
      }
    } else if (child.get() instanceof Expressions.ComponentCondSub) {
      const sub = child.findDirectExpression(Expressions.ComponentCond);
      if (sub !== undefined && hasKeyCompare(sub, component)) {
        return true;
      }
    }
  }
  return false;
}

/** True if the WHERE condition can be optimized with a sorted key: a conjunct has to compare a component that covers
 *  the start of the key with =, <, <=, >, >=, BETWEEN or IS INITIAL. Negations are resolved first,
 *  "NOT ( k <> 1 OR n = 2 )" is "k = 1 AND n <> 2" */
export function isOptimizableForSortedKey(cond: ExpressionNode, coversStart: (component: string) => boolean,
                                          negated = false): boolean {
  if (cond.findDirectTokenByText("EQUIV") !== undefined) {
    // neither side has to be true, also when negated
    return false;
  }

  // the operands of each part between OR
  const parts: ExpressionNode[][] = [[]];
  for (const child of cond.getChildren()) {
    if (child instanceof ExpressionNode) {
      parts[parts.length - 1].push(child);
    } else if (child.concatTokens().toUpperCase() === "OR") {
      parts.push([]);
    }
  }

  // when negated, AND and OR switch: each part between OR is a conjunct, but the operands of an AND are not
  let conjuncts: ExpressionNode[] = [];
  if (negated) {
    conjuncts = parts.filter(p => p.length === 1).map(p => p[0]);
  } else if (parts.length === 1) {
    conjuncts = parts[0];
  }

  return conjuncts.some(c => {
    const negatedConjunct = negated !== (countLeadingNot(c) % 2 === 1);
    if (c.get() instanceof Expressions.ComponentCompare) {
      return isSortedKeyCompare(c, coversStart, negatedConjunct);
    }
    const sub = c.findDirectExpression(Expressions.ComponentCond);
    return sub !== undefined && isOptimizableForSortedKey(sub, coversStart, negatedConjunct);
  });
}

function isSortedKeyCompare(compare: ExpressionNode, coversStart: (component: string) => boolean, negated: boolean): boolean {
  const chain = compare.findDirectExpression(Expressions.ComponentChainSimple);
  // the start of the component, "k(2)", is possible too, but not a part at an offset
  if (chain === undefined || chain.findDirectExpression(Expressions.FieldOffset) !== undefined) {
    return false;
  }
  const name = chain.getChildren()
    .filter(c => !(c.get() instanceof Expressions.FieldLength))
    .map(c => c.concatTokens()).join("").toUpperCase();
  if (coversStart(name) === false) {
    return false;
  }

  const operator = compare.findDirectExpression(Expressions.CompareOperator)?.concatTokens().toUpperCase();
  switch (operator) {
    case undefined:
      break;
    case "=":
    case "EQ":
      return negated === false;
    case "<>":
    case "NE":
      return negated;
    case "<":
    case "LT":
    case ">":
    case "GT":
    case "<=":
    case "LE":
    case ">=":
    case "GE":
      // negated it is the opposite comparison
      return true;
    default:
      // also the obsolete forms "=<", "=>" and "><", as far as we know they are not optimized
      return false;
  }

  const not = compare.getChildren().slice(countLeadingNot(compare))
    .some(c => c instanceof TokenNode && c.concatTokens().toUpperCase() === "NOT");
  if (compare.findDirectTokenByText("BETWEEN") !== undefined) {
    // as far as we know, only the NOT of NOT BETWEEN matters, not one in front of the comparison
    return not === false;
  } else if (compare.findDirectTokenByText("INITIAL") !== undefined) {
    return not === negated;
  }
  return false;
}
