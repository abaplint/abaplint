import {seq, ver, tok, Expression, altPrio, AlsoIn, stopBefore1} from "../combi";
import {Release} from "../../../version";
import {WAt, ParenLeft, ParenLeftW, WParenRightW} from "../../1_lexer/tokens";
import {SQLAliasField, Source, SimpleSource3, SQLTypedLiteral} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class SQLSource extends Expression {
  public getRunnable(): IStatementRunnable {
    // rule ParserMissingSpace makes sure the whitespace is correct
    const paren = seq(altPrio(tok(ParenLeftW), tok(ParenLeft)), Source, tok(WParenRightW));

    const at = ver(Release.v740sp05, seq(tok(WAt), altPrio(SimpleSource3, paren)), {also: AlsoIn.OpenABAP});

    // "intf~attr->comp" is an old syntax host variable dereferenced via an interface attribute, not a table alias,
    // the alias is dropped so SimpleSource3 reads the whole chain
    const alias = seq(SQLAliasField, stopBefore1("->"));

    return altPrio(SQLTypedLiteral, alias, SimpleSource3, at);
  }
}