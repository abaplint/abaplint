import {IStatement} from "./_statement";
import {verNotLang, seq, opt, altPrio, per, optPrio, ver, AlsoIn} from "../combi";
import {Target, Source} from "../expressions";
import {LanguageVersion, Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class CallTransaction implements IStatement {

  public getMatcher(): IStatementRunnable {

    const options = seq("OPTIONS FROM", Source);
    const messages = seq("MESSAGES INTO", Target);

    const auth = ver(Release.v740sp02, seq(altPrio("WITH", "WITHOUT"), "AUTHORITY-CHECK"), {also: AlsoIn.OpenABAP});

    const perm = per(seq("UPDATE", Source),
                     options,
                     messages,
                     seq("MODE", Source));

    const using = seq("USING", Source, opt(perm));

    const ret = seq("CALL TRANSACTION",
                    Source,
                    optPrio(auth),
                    optPrio(altPrio("AND SKIP FIRST SCREEN", using)));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
