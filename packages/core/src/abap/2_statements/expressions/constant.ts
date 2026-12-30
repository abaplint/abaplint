import {altPrio, Expression} from "../combi";
import {ConstantString, TextElementString, Integer, ConcatenatedConstant} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class Constant extends Expression {
  private readonly numberOnly: boolean;

  /** numberOnly: an operand of a calculation, text is not possible */
  public constructor(numberOnly: boolean = false) {
    super();
    this.numberOnly = numberOnly;
  }

  public getRunnable(): IStatementRunnable {
    if (this.numberOnly === true) {
      return new Integer();
    }

    // concatenation first, its first part can be a text element string, "'a'(001) & 'b'"
    return altPrio(ConcatenatedConstant,
                   TextElementString,
                   ConstantString,
                   Integer);
  }
}