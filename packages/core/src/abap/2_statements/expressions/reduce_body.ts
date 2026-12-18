import {Expression, seq, opt, plus} from "../combi";
import {Let, For, ReduceInitDefinition} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {ReduceNext} from "./reduce_next";

export class ReduceBody extends Expression {
  public getRunnable(): IStatementRunnable {
    const init = seq("INIT", plus(ReduceInitDefinition));

    return seq(opt(Let),
               init,
               plus(For),
               ReduceNext);
  }
}