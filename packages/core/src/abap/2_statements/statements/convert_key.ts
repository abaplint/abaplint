import {IStatement} from "./_statement";
import {seq, ver, AlsoIn, verNotLang, altPrio} from "../combi";
import {Target, Source, NamespaceSimpleName, Dynamic} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {Release, LanguageVersion} from "../../../version";

// EML, converts a preliminary key to the final key, in COMMIT ENTITIES BEGIN ... END
export class ConvertKey implements IStatement {

  public getMatcher(): IStatementRunnable {
    const s = seq("CONVERT KEY OF", altPrio(NamespaceSimpleName, Dynamic), "FROM", Source, "TO", Target);
    return verNotLang(LanguageVersion.KeyUser, ver(Release.v754, s, {also: AlsoIn.OpenABAP}));
  }

}
