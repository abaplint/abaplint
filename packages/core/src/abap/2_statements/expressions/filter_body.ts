import {Expression, seq, altPrio, optPrio} from "../combi";
import {Source, SimpleName, ComponentCond} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class FilterBody extends Expression {
  public getRunnable(): IStatementRunnable {
    const inn = seq("IN", Source);
    const using = seq("USING KEY", SimpleName);
    return seq(
      Source,
      optPrio(using),
      optPrio("EXCEPT"),
      // USING KEY for itab is not possible between EXCEPT and IN
      optPrio(altPrio(seq(inn, optPrio(using)), using)),
      seq("WHERE", ComponentCond));
  }
}