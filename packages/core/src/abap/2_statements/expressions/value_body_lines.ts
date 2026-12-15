import {seq, Expression, optPrio, altPrio, per, ver, AlsoIn} from "../combi";
import {Dynamic, SimpleName, Source} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ValueBodyLines extends Expression {
  public getRunnable(): IStatementRunnable {
    const from = seq("FROM", Source);
    const to = seq("TO", Source);
    const step = ver(Release.v757, seq("STEP", Source), {also: AlsoIn.OpenABAP});
    const usingKey = seq("USING KEY", altPrio(SimpleName, Dynamic));

    // the additions can be specified in any order
    return seq("LINES OF", Source, optPrio(per(from, to, step, usingKey)));
  }
}
