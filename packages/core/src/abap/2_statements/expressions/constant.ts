import {altPrio, Expression} from "../combi";
import {ConstantString, TextElementString, Integer, ConcatenatedConstant} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class Constant extends Expression {
  public getRunnable(): IStatementRunnable {
    // concatenation first, its first part can be a text element string, "'a'(001) & 'b'"
    return altPrio(ConcatenatedConstant,
                   TextElementString,
                   ConstantString,
                   Integer);
  }
}