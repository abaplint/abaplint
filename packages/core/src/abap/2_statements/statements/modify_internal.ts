import {IStatement} from "./_statement";
import {seq, opt, alt, altPrio, per, plus, ver, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {FSTarget, Target, Source, Dynamic, ComponentCond, ComponentChainSimple, SimpleName} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class ModifyInternal implements IStatement {

  public getMatcher(): IStatementRunnable {
    const index = seq("INDEX", Source);
    const from = seq("FROM", Source);
    const transporting = seq("TRANSPORTING", plus(alt(ComponentChainSimple, Dynamic)));

    const where = seq("WHERE", ComponentCond);
    const elseUnassign = ver(Release.v757, "ELSE UNASSIGN", {also: AlsoIn.OpenABAP});
    const assigning = seq("ASSIGNING", FSTarget, opt(elseUnassign));
    const reference = seq("REFERENCE INTO", Target);
    const using = seq("USING KEY", altPrio(SimpleName, Dynamic));
    const result = alt(assigning, reference);
    const additions = per(where, using);

    const target = alt(Target, Dynamic);

    const options = alt(
      per(index, transporting, result),
      seq(from, opt(per(index, transporting, using, result))),
      seq(per(index, transporting, using, result), from, opt(per(index, transporting))),
      seq(per(index, transporting, using), from, opt(per(index, transporting, result))));

    const long = seq("MODIFY", opt("TABLE"), target, opt(options), opt(additions));

    const simple = seq("MODIFY TABLE", target, per(from, using));

    return alt(long, simple);
  }

}