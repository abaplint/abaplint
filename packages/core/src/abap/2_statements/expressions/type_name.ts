import {seq, alt, optPrio, tok, regex as reg, Expression, starPrio} from "../combi";
import {StaticArrow, Dash, InstanceArrow} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

// todo, can this be replaced with one of the FieldChain expressions?

export class TypeName extends Expression {

  public getRunnable(): IStatementRunnable {
    // the escape character is only possible at the start of the chain
    const first = reg(/^!?[\w~\/%$]+$/);
    const name = reg(/^[\w~\/%$]+$/);
    const type = seq(alt(tok(StaticArrow), tok(InstanceArrow)), name);
    const field = seq(tok(Dash), name);
    return seq(first, optPrio(type), starPrio(field));
  }

}