import {IStatement} from "./_statement";
import {verNotLang, seq, star, altPrio} from "../combi";
import {Target, Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class Compute implements IStatement {

  public getMatcher(): IStatementRunnable {
    // EXACT is only possible with a single target
    const exact = seq("EXACT", Target, "=", Source);
    const equals = seq(Target, "=", star(seq(Target, "=")), Source);

    const ret = seq("COMPUTE", altPrio(exact, equals));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
