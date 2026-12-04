import {IStatement} from "./_statement";
import {LanguageVersion} from "../../../version";
import {seq, alt, opt, regex, altPrio, verNotLang, plus, tok, stopBefore1} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {SourceFieldSymbol, FieldSub, Dynamic, FieldLength, FieldOffset} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class At implements IStatement {

  public getMatcher(): IStatementRunnable {
    const field = alt(seq(FieldSub, opt(FieldOffset), opt(FieldLength)),
                      Dynamic,
                      SourceFieldSymbol);

    const atNew = seq("NEW", field);
    const atEnd = seq("END OF", field);
    const name = regex(/^[%\w]+$/);
    // field group with dashes, "AT op-raster.", not "AT LINE-SELECTION." and friends
    const dashed = seq(stopBefore1("LINE", "USER", "SELECTION"), name, plus(seq(tok(Dash), name)));
    const group = altPrio(dashed, name);

    const ret = seq("AT", altPrio(atNew, atEnd, group));

    return verNotLang(LanguageVersion.KeyUser, ret);
  }

}