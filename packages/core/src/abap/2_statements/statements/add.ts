import {IStatement} from "./_statement";
import {LanguageVersion} from "../../../version";
import {seq, altPrio, per, opt, verNotLang} from "../combi";
import {Target, Source, SimpleSource3} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class Add implements IStatement {

  public getMatcher(): IStatementRunnable {
    const to = seq("TO", Target);
    const accordingTo = seq("ACCORDING TO", Source);
    const giving = seq("GIVING", Source);
    const range = seq("RANGE", Source);
    const then = seq("THEN", Source, "UNTIL", Source, opt(per(giving, accordingTo)), opt(to), opt(range));

    // obsolete, sums the equally spaced components from n1 onwards
    const from = seq("FROM", Source, "TO", Source, "GIVING", Target);

    const ret = seq("ADD", SimpleSource3, altPrio(to, then, from));

    return verNotLang(LanguageVersion.KeyUser, ret);
  }

}