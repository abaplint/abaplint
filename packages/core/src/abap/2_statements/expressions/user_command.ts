import {Expression, altPrio, seq, optPrio, tok, regex as reg} from "../combi";
import {DashW, PlusW} from "../../1_lexer/tokens";
import {Constant, TextElement} from ".";
import {IStatementRunnable} from "../statement_runnable";

// function code after USER-COMMAND, taken literally by the ABAP compiler, max 20 characters,
// eg. "=ente", "cli-", "cli+", "text-013", "/0"
export class UserCommand extends Expression {
  public getRunnable(): IStatementRunnable {
    const code = seq(reg(/^[\w\?\/=%\$&\*#!~]{1,20}$/), optPrio(altPrio(tok(DashW), tok(PlusW))));
    return altPrio(TextElement, Constant, code);
  }
}
