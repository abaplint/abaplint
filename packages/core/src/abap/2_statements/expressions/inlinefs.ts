import {seq, tok, ver, altPrio, failCombinator, regex as reg, Expression, AlsoIn} from "../combi";
import {ParenRightW, ParenLeft} from "../../1_lexer/tokens";
import {TargetFieldSymbol} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class InlineFS extends Expression {
  public getRunnable(): IStatementRunnable {
    const right = tok(ParenRightW);
    const left = tok(ParenLeft);
    // the escape character is not possible inside the parentheses
    const escaped = seq(reg(/^!/), failCombinator());
    const fs = seq("FIELD-SYMBOL", left, altPrio(escaped, TargetFieldSymbol), right);

    return ver(Release.v740sp02, fs, {also: AlsoIn.OpenABAP});
  }
}