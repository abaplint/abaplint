import {seq, Expression, altPrio} from "../combi";
import {Integer, SimpleFieldChain, ConstantString, ConcatenatedConstant} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class Decimals extends Expression {
  public getRunnable(): IStatementRunnable {
    const ret = seq("DECIMALS", altPrio(Integer, ConcatenatedConstant, ConstantString, SimpleFieldChain));
    return ret;
  }
}
