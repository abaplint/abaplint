import {seq, opt, Expression, tok, alt, altPrio, ver, AlsoIn, failCombinator} from "../combi";
import {ClassName, MessageNumber, MessageSource, ParameterListS, RaiseWith, SimpleSource3, Source} from ".";
import {ParenLeft, ParenLeftW, ParenRightW, WParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";

export class Throw extends Expression {
  public getRunnable(): IStatementRunnable {
    // the TYPE is optional here, but not in the statement MESSAGE, so it is not part of MessageSource
    const withoutType = seq("ID", SimpleSource3, "NUMBER", altPrio(MessageNumber, SimpleSource3));

    const message = seq("MESSAGE",
                        altPrio(MessageSource, withoutType),
                        opt(RaiseWith));

    const using = ver(Release.v752, "USING MESSAGE", {also: AlsoIn.OpenABAP});

    // the parameters of the constructor follow the message without EXPORTING, which is not an operand of WITH
    const exporting = seq("EXPORTING", ParameterListS, failCombinator());
    const withMessage = seq(altPrio(using, message), altPrio(exporting, opt(ParameterListS)));

    return seq("THROW",
               opt(altPrio("RESUMABLE", "SHORTDUMP")),
               ClassName,
               altPrio(tok(ParenLeftW), tok(ParenLeft)),
               opt(alt(Source, ParameterListS, withMessage)),
               altPrio(tok(WParenRightW), tok(ParenRightW)));
  }
}