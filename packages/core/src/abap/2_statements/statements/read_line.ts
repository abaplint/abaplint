import {IStatement} from "./_statement";
import {verNotLang, str, seq, per, opt, alt, altPrio, star, stopBefore, stopBefore1} from "../combi";
import {Target, Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ReadLine implements IStatement {

  public getMatcher(): IStatementRunnable {
    const val = seq("LINE VALUE INTO", Target);

    const into = seq(Target, "INTO", Target);
    const first = altPrio(into, Target);
    // the list ends at the next addition, a field with the name of an addition is possible in front of INTO
    const next = altPrio(into, seq(stopBefore("LINE", "VALUE"),
                                   stopBefore("OF", "PAGE"),
                                   stopBefore("OF", "CURRENT"),
                                   stopBefore1("INDEX"),
                                   Target));

    const field = seq("FIELD VALUE", first, star(next));

    const index = seq("INDEX", Source);

    const page = seq("OF PAGE", Source);

    const current = str("OF CURRENT PAGE");

    const ret = seq("READ",
                    alt("CURRENT LINE", seq("LINE", Source)),
                    opt(per(val, index, field, page, current)));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
