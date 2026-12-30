import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../nodes";
import {SyntaxInput} from "../_syntax_input";
import {Compare} from "./compare";
import {FieldChain} from "./field_chain";
import {ReferenceType} from "../_reference";

export class Cond {
  /** @param followed the condition is followed by something else than ")" or the end of the statement, like THEN */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, followed = false): void {
    for (const t of node.findDirectExpressions(Expressions.CondSub)) {
      const c = t.findDirectExpression(Expressions.Cond);
      if (c) {
        Cond.runSyntax(c, input);
      }
    }

    const children = node.getChildren();
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child instanceof ExpressionNode && child.get() instanceof Expressions.Compare) {
        const next = children[i + 1];
        const equiv = next instanceof TokenNode && next.getFirstToken().getStr().toUpperCase() === "EQUIV";
        Compare.runSyntax(child, input, next === undefined ? followed : equiv);
      }
    }

    for (const t of node.findDirectExpressions(Expressions.FieldChain)) {
      FieldChain.runSyntax(t, input, ReferenceType.DataReadReference);
    }
  }
}