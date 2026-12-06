import {IStatement} from "./_statement";
import {verNotLang, str, seq, perPrio, opt, alt, altPrio, plus, star} from "../combi";
import {ReadDataObject, Target, Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ReadLine implements IStatement {

  public getMatcher(): IStatementRunnable {
    const val = seq("LINE VALUE INTO", Target);

    const fields = altPrio(seq(ReadDataObject, "INTO", Target), Target);

    const field = seq("FIELD VALUE", plus(fields));
    // Accept a trailing field named INTO when no complete explicit INTO pairing fits.
    const trailingInto = seq("FIELD VALUE", star(fields), Target, Target);
    const additions = (...options: IStatementRunnable[]) =>
      alt(opt(perPrio(val, field, ...options)), perPrio(val, trailingInto, ...options));

    const index = seq("INDEX", Source);

    const page = seq("OF PAGE", Source);

    const current = str("OF CURRENT PAGE");

    // Prefer the documented order before interpreting keyword-named fields as late additions.
    const currentLine = seq("CURRENT LINE", alt(seq(opt(val), field), additions()));
    const numberedFields = seq(opt(perPrio(val, index, page, current)), field);
    const numberedLine = seq("LINE", Source, alt(numberedFields, additions(index, page, current)));
    const ret = seq("READ", altPrio(currentLine, numberedLine));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
