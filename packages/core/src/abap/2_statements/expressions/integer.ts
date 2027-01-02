import {seq, tok, regex as reg, Expression, optPrio, altPrio} from "../combi";
import {WDash, WPlus} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

export class Integer extends Expression {
  public getRunnable(): IStatementRunnable {
    const modifier = optPrio(altPrio(tok(WDash), tok(WPlus)));
    return seq(modifier, reg(/^\d+$/));
  }
}