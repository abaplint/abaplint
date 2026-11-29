import {IStatement} from "./_statement";
import {seq, alt, altPrio, optPrio} from "../combi";
import {Target, Source} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class Clear implements IStatement {

  public getMatcher(): IStatementRunnable {
    const wit = seq("WITH", Source);

    const mode = altPrio("IN CHARACTER MODE", "IN BYTE MODE");

    // NULL is a data object if a mode or the rest of an expression follows
    const addition = alt("WITH NULL", seq(wit, optPrio(mode)), mode);

    return seq("CLEAR",
               Target,
               optPrio(addition));
  }

}