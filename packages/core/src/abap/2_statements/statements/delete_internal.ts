import {IStatement} from "./_statement";
import {seq, alt, opt, optPrio, per, plus, altPrio, ver, verNotLang, AlsoIn} from "../combi";
import {Target, Source, Dynamic, ComponentCompare, ComponentCond, SimpleName, FieldOffset, FieldLength, SimpleFieldChain2} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {LanguageVersion, Release} from "../../../version";

export class DeleteInternal implements IStatement {

  public getMatcher(): IStatementRunnable {
// todo, is READ and DELETE similar? something can be reused?
    const index = seq("INDEX", Source);

    const keyName = altPrio(SimpleName, Dynamic);
    const using = seq("USING KEY", keyName);

    const from = seq("FROM", Source);

    const step = ver(Release.v757, seq("STEP", Source), {also: AlsoIn.OpenABAP});

    // USING KEY, FROM, TO and STEP in any order
    const fromTo = opt(per(using, from, seq("TO", Source), step));

    // WHERE (dynamic) blocked in KeyUser
    const where = seq("WHERE", alt(ComponentCond, verNotLang(LanguageVersion.KeyUser, Dynamic)));

    const key = seq("WITH TABLE KEY",
                    opt(seq(keyName, "COMPONENTS")),
                    plus(ComponentCompare));

    const table = seq("TABLE",
                      Target,
                      alt(per(index, using), seq(optPrio(from), optPrio(using)), key));

    const other = seq(Target,
                      alt(per(index, using), fromTo, key), opt(where));

    const f = seq(SimpleFieldChain2, optPrio(FieldOffset), optPrio(FieldLength));

    const duplicates = seq("DUPLICATES FROM",
                           Target,
                           optPrio(using),
                           opt(seq("COMPARING", altPrio("ALL FIELDS", plus(altPrio(f, Dynamic))))),
                           optPrio(using));

    const adjacent = seq("ADJACENT", duplicates);

    // before "other", there it is the deletion from an internal table named "duplicates"
    return seq("DELETE", alt(table, adjacent, ver(Release.Newest, duplicates), other));
  }

}