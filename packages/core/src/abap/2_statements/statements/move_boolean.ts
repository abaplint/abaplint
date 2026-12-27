import {IStatement} from "./_statement";
import {ver, seq} from "../combi";
import {Target, Cond} from "../expressions";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

/** "target = a > b.", the assignment of a Boolean value expression. It is tried after Move,
 *  so "a = b = c." stays a multiple assignment, and "a = b." the assignment of the value of b */
export class MoveBoolean implements IStatement {

  public getMatcher(): IStatementRunnable {
    return ver(Release.Newest, seq(Target, "=", Cond));
  }

}
