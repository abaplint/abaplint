import {tok, seq, Expression, ver, optPrio, altPrio, plusPrio, starPrio, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {TypeNameOrInfer, Source, ParameterListS, Let, For, ValueBase, ValueBodyLine} from ".";
import {ParenLeftW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {FieldAssignment} from "./field_assignment";

// note: this can also be new data reference
export class NewObject extends Expression {
  public getRunnable(): IStatementRunnable {
    // nothing, constructor parameters, components, or a single value
    const parameters = seq(optPrio(Let), altPrio(")", seq(ParameterListS, ")"), seq(Source, ")")));

    // components and rows of a data type, as in ValueBody, but without OPTIONAL and DEFAULT
    const body = seq(optPrio(Let),
                     optPrio(ValueBase),
                     starPrio(For),
                     plusPrio(altPrio(FieldAssignment, ValueBodyLine)),
                     ")");

    // each alternative includes the closing parenthesis, so the next one is only tried when the content does not fit
    const neww = seq("NEW",
                     TypeNameOrInfer,
                     tok(ParenLeftW),
                     altPrio(parameters, body));

    return ver(Release.v740sp02, neww, {also: AlsoIn.OpenABAP});
  }
}
