import {alt, seq, ver, tok, Expression, AlsoIn, altPrio} from "../combi";
import {Release} from "../../../version";
import {WAt, ParenLeft, ParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {Source, SimpleSource3} from ".";
import {IStatementRunnable} from "../statement_runnable";

// todo, delete this expression, its the same as SQLSource?
export class SQLSourceSimple extends Expression {
  public getRunnable(): IStatementRunnable {
    // rule ParserMissingSpace makes sure the whitespace is correct
    const paren = seq(altPrio(tok(ParenLeftW), tok(ParenLeft)), Source, tok(WParenRightW));

    const at = ver(Release.v740sp05, seq(tok(WAt), alt(SimpleSource3, paren)), {also: AlsoIn.OpenABAP});

    return alt(SimpleSource3, at);
  }
}