import {IStatement} from "./_statement";
import {alt, opt, optPrio, per, seq, str, ver, AlsoIn, verNotLang} from "../combi";
import {NamespaceSimpleName, Target} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {Release, LanguageVersion} from "../../../version";

export class CommitEntities implements IStatement {

  public getMatcher(): IStatementRunnable {

    const failed = seq("FAILED", Target);
    const reported = seq("REPORTED", Target);

    const responses = seq("RESPONSES", per(failed, reported));

    const responseOf = seq("RESPONSE OF", NamespaceSimpleName, per(failed, reported));

    const s = seq("COMMIT ENTITIES",
                  optPrio("IN SIMULATION MODE"),
                  opt(responses),
                  opt(responseOf));

    // long form, COMMIT ENTITIES BEGIN ... COMMIT ENTITIES END, with CONVERT KEY OF in between
    const begin = seq("COMMIT ENTITIES BEGIN", opt(responses), opt(responseOf));
    const end = str("COMMIT ENTITIES END");

    return verNotLang(LanguageVersion.KeyUser, ver(Release.v754, alt(s, begin, end), {also: AlsoIn.OpenABAP}));
  }

}
