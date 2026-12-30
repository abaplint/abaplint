import {seq, alt, Expression} from "../combi";
import {AttributeName, Constant, SimpleFieldChain2} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** the start value of an interface attribute, behind DATA VALUES of INTERFACES */
export class DataValue extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(AttributeName, "=", alt(Constant, SimpleFieldChain2));
  }
}
