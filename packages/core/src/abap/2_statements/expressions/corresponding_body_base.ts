import {seq, tok, Expression, altPrio, optPrio, ver} from "../combi";
import {WParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {Source} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class CorrespondingBodyBase extends Expression {
  public getRunnable(): IStatementRunnable {
    const base = seq(tok(WParenLeftW), Source, tok(WParenRightW));
    // "APPENDING ( base )" and "APPENDING BASE ( base )" have the same meaning
    const appending = ver(Release.v756, seq("APPENDING", optPrio("BASE"), base));
    return altPrio(appending, seq("BASE", base));
  }
}
