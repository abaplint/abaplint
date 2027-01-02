import {Expression, seq, star, alt, opt, plus} from "../combi";
import {Source, Throw, Let} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class SwitchBody extends Expression {
  public getRunnable(): IStatementRunnable {
    const or = seq("OR", Source);

    // a LET expression is possible in front of the body and in front of each result
    const result = seq(opt(Let), alt(Source, Throw));

    const swhen = seq("WHEN", Source, star(or), "THEN", result);

    return seq(
      opt(Let),
      Source,
      plus(swhen),
      opt(seq("ELSE", result)));
  }
}
