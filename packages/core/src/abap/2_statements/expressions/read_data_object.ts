import {Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {Target} from "./target";

export class ReadDataObject extends Expression {
  public getRunnable(): IStatementRunnable {
    return new Target();
  }
}
