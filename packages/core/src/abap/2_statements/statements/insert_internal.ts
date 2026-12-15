import {IStatement} from "./_statement";
import {str, seq, opt, per, ver, altPrio, alt, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {FSTarget, Target, Source, Dynamic, SimpleSource4, SimpleName} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class InsertInternal implements IStatement {

  public getMatcher(): IStatementRunnable {
    const target = altPrio(Source, Dynamic);
    const elseUnassign = ver(Release.v757, "ELSE UNASSIGN", {also: AlsoIn.OpenABAP});
    const assigning = seq("ASSIGNING", FSTarget, opt(elseUnassign));
    const ref = seq("REFERENCE INTO", Target);
    const index = seq("INDEX", Source);
    const initial = str("INITIAL LINE");
    const into = seq("INTO", Target);
    const intoTable = seq("INTO TABLE", Target, opt(alt(ref, assigning)));

    const to = seq("TO", Source);
    const from = seq("FROM", Source);
    const fromTo = opt(per(from, to));
    const step = ver(Release.v757, seq("STEP", Source), {also: AlsoIn.OpenABAP});
    const usingKey = seq("USING KEY", altPrio(SimpleName, Dynamic));

    const foo = alt(intoTable,
                    seq(into, opt(per(index, alt(ref, assigning)))),
                    per(index, alt(ref, assigning)));

    const lines = seq("LINES OF",
                      target,
                      opt(fromTo),
                      opt(step),
                      opt(usingKey));

    const src = alt(SimpleSource4, ver(Release.v740sp02, Source, {also: AlsoIn.OpenABAP}));

    const tab = seq("TABLE", Source);

    const ret = seq("INSERT",
                    altPrio(tab, seq(altPrio(initial, lines, src), foo)));

    return ret;
  }

}