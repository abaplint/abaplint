import {seq, tok, altPrio, failCombinator, regex as reg, Expression} from "../combi";
import {ParenLeft, ParenRightW} from "../../1_lexer/tokens";
import {FormParamName} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class PassByValue extends Expression {
  public getRunnable(): IStatementRunnable {
    // the escape character can be in front of VALUE, but not inside the parentheses
    const escaped = seq(reg(/^!/), failCombinator());

    const value = seq(altPrio("VALUE", "!VALUE"),
                      tok(ParenLeft),
                      altPrio(escaped, FormParamName),
                      tok(ParenRightW));

    return value;
  }
}