import {Expression, seq, tok, altPrio, regex as reg} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {TextElementKey} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class TextElement extends Expression {
  public getRunnable(): IStatementRunnable {
    // the escape character is part of the first token, "!text-001"
    return seq(altPrio("TEXT", reg(/^!TEXT$/i)), tok(Dash), TextElementKey);
  }
}