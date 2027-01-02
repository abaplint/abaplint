import {IStatement} from "./_statement";
import {seq, ver, tok, plus, alt, altPrio, optPrio, opt, per, AlsoIn} from "../combi";
import {EMLEntityPath, EntityAssociation, NamespaceSimpleName, SimpleName, Source, Target} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";
import {WParenLeftW, WParenRightW} from "../../1_lexer/tokens";

export class ReadEntities implements IStatement {

  public getMatcher(): IStatementRunnable {
    const from = seq("FROM", Source);
    const fields = seq("FIELDS", tok(WParenLeftW), plus(SimpleName), tok(WParenRightW), "WITH", Source);
    const all = seq("ALL FIELDS WITH", Source);
    const result = seq("RESULT", Target);
    const failed = seq("FAILED", Target);
    const reported = seq("REPORTED", Target);

    const privileged = seq(opt(ver(Release.v912, "FORWARDING")), "PRIVILEGED");
    const mode = altPrio("IN LOCAL MODE", privileged);

    const execute = seq("EXECUTE", SimpleName, from);

    const foo = seq(opt(seq("BY", EMLEntityPath)),
                    alt(fields, from, all, execute),
                    optPrio(result));

    const entity = seq("ENTITY", NamespaceSimpleName,
                       plus(foo));

    const s = seq("ENTITIES OF", NamespaceSimpleName,
                  optPrio(mode),
                  plus(entity),
                  optPrio(seq("LINK", Target)),
                  optPrio(per(failed, reported)));

    const dynamic = seq("ENTITIES", optPrio(mode), "OPERATIONS", Source,
                        optPrio(per(failed, reported)));

    const byall = seq("BY", EMLEntityPath, all);
    const by = seq("BY", EMLEntityPath, fields);
    const sub = seq(alt(all, fields, from, by, byall), result);
    const single = seq("ENTITY", optPrio(mode), alt(NamespaceSimpleName, EntityAssociation), plus(sub), optPrio(failed), optPrio(reported));
    return ver(Release.v754, seq("READ", alt(s, dynamic, single)), {also: AlsoIn.OpenABAP});
  }

}
