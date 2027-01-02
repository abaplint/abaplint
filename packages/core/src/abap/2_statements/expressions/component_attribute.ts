import {seq, tok, star, altPrio, optPrio, Expression} from "../combi";
import {ComponentName, Dereference, FieldOffset, FieldLength} from ".";
import {Dash, InstanceArrow} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {TableBody} from "./table_body";

/** a component with a reference type and what it points at, the arrow is mandatory */
export class ComponentAttribute extends Expression {
  public getRunnable(): IStatementRunnable {
    const dash = seq(tok(Dash), ComponentName);
    const arrow = altPrio(Dereference, seq(tok(InstanceArrow), ComponentName));

    return seq(ComponentName, star(dash), arrow, star(altPrio(arrow, dash)),
               optPrio(TableBody), optPrio(FieldOffset), optPrio(FieldLength));
  }
}
