import {IStatement} from "./_statement";
import {seq, opt, alt, optPrio} from "../combi";
import {Target, Source, FSTarget} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class Collect implements IStatement {

  public getMatcher(): IStatementRunnable {
    const into = seq("INTO", Target);
    const assigning = seq("ASSIGNING", FSTarget, optPrio("CASTING"));
    const reference = seq("REFERENCE INTO", Target);

    return seq("COLLECT",
               Source,
               opt(into),
               opt(alt(assigning, reference)));
  }

}