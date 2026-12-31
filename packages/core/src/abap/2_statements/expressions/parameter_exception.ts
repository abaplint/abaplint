import {seq, altPrio, Expression, optPrio, tok, verNotLang, regex as reg} from "../combi";
import {LanguageVersion} from "../../../version";
import {Dash} from "../../1_lexer/tokens";
import {ComponentName, Integer, ParameterName, SimpleFieldChain, Target} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class ParameterException extends Expression {
  public getRunnable(): IStatementRunnable {
    // classic function modules can have exceptions named by a number like "01", not an Integer, the leading zero matters
    const numeric = verNotLang(LanguageVersion.Cloud, reg(/^\d+$/));
    const name = altPrio("OTHERS", seq(ParameterName, tok(Dash), ComponentName), ParameterName, numeric);
    return seq(name,
               optPrio(seq("=",
                           altPrio(Integer, SimpleFieldChain),
                           optPrio(seq("MESSAGE", Target)))));
  }
}
