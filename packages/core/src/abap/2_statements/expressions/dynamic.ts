import {seq, altPrio, tok, Expression} from "../combi";
import {WParenLeft, ParenLeft, ParenRightW, ParenRight, Dash, Plus} from "../../1_lexer/tokens";
import {FieldChain, Constant, Integer} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class Dynamic extends Expression {
  public getRunnable(): IStatementRunnable {
    // a number with a sign directly after the parenthesis, "(-1)"
    const signed = seq(altPrio(tok(Dash), tok(Plus)), Integer);

    const ret = seq(altPrio(tok(WParenLeft), tok(ParenLeft)),
                    altPrio(FieldChain, Constant, signed),
                    altPrio(tok(ParenRightW), tok(ParenRight)));

    return ret;
  }
}