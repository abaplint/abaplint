import {Dash} from "../../1_lexer/tokens";
import {Expression, starPrio, seq, tok, altPrio, verNotLang, regex as reg} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {LanguageVersion} from "../../../version";
import {Field} from "./field";

/** non class based exception name, in classic function modules the name can also be a number like "01" */
export class ExceptionName extends Expression {
  public getRunnable(): IStatementRunnable {
    return altPrio(seq(Field, starPrio(seq(tok(Dash), Field))), verNotLang(LanguageVersion.Cloud, reg(/^\d+$/)));
  }
}