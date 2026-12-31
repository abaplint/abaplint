import {IStatement} from "./_statement";
import {opt, seq, alt, altPrio, optPrio, ver, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {FSTarget, Target, Field, Source, SimpleSource4, SimpleName, Dynamic} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class Append implements IStatement {

  public getMatcher(): IStatementRunnable {
    const assigning = seq("ASSIGNING", FSTarget);
    const reference = seq("REFERENCE INTO", Target);
    const sorted = seq("SORTED BY", Field);

    const fromIndex = seq("FROM", Source);
    const toIndex = seq("TO", Source);
    const toTarget = seq("TO", Target);
    const step = ver(Release.v757, seq("STEP", Source), {also: AlsoIn.OpenABAP});
    const usingKey = seq("USING KEY", altPrio(SimpleName, Dynamic));

// Source first, SimpleSource4 reads the condition of "xsdbool( a = b )" as the parameters of a method call
    const src = alt(ver(Release.v740sp02, Source, {also: AlsoIn.OpenABAP}), SimpleSource4);

    return seq("APPEND",
               altPrio("INITIAL LINE", seq(optPrio("LINES OF"), src)),
               optPrio(fromIndex),
               opt(seq(opt(toIndex), opt(step), opt(usingKey), toTarget)),
               optPrio(sorted),
               opt(altPrio(assigning, reference)),
               optPrio("CASTING"));
  }

}