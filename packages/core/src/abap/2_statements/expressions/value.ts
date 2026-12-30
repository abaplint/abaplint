import {seq, alt, Expression} from "../combi";
import {SimpleFieldChain2, Constant} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class Value extends Expression {
  public getRunnable(): IStatementRunnable {
    const ret = seq("VALUE", alt(Constant, SimpleFieldChain2, "IS INITIAL"));
    return ret;
  }
}