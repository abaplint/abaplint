import {seq, alt, star, optPrio, ver, Expression} from "../combi";
import {ComponentCompare, ComponentCondSub} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ComponentCond extends Expression {
  public getRunnable(): IStatementRunnable {
    const operator = alt("AND", "OR");

    const cnd = alt(ComponentCompare, ComponentCondSub);

    const operand = seq(cnd, star(seq(operator, cnd)));

    // EQUIV binds weaker than AND and OR, and is only expected once without parentheses
    return seq(operand, optPrio(ver(Release.v702, seq("EQUIV", operand))));
  }
}