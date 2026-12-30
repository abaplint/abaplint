import {seq, Expression, altPrio} from "../combi";
import {Integer, SimpleFieldChain2, ConstantString, ConcatenatedConstant} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class Length extends Expression {
  public getRunnable(): IStatementRunnable {
    const ret = seq("LENGTH", altPrio(Integer, ConcatenatedConstant, ConstantString, SimpleFieldChain2));
    return ret;
  }
}