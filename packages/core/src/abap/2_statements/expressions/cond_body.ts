import {seq, Expression, altPrio, plusPrio, optPrio} from "../combi";
import {Cond, Source, Throw, Let} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class CondBody extends Expression {
  public getRunnable(): IStatementRunnable {
    // a LET expression is possible in front of the body and in front of each result
    const result = seq(optPrio(Let), altPrio(Throw, Source));

    const when = seq("WHEN", altPrio(Cond, Source), "THEN", result);

    const elsee = seq("ELSE", result);

    return seq(optPrio(Let),
               plusPrio(when),
               optPrio(elsee));
  }
}
