import {IStatement} from "./_statement";
import {verNotLang, seq, opt, alt, tok, altPrio, starPrio, plusPrio} from "../combi";
import {Constant, FieldChain, FormName, Integer} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {ParenRightW, WParenLeft} from "../../1_lexer/tokens";

export class Field implements IStatement {

  public getMatcher(): IStatementRunnable {
    const onInput = alt("ON INPUT", "ON REQUEST", "ON CHAIN-REQUEST", "ON CHAIN-INPUT");
    const moduleOptions = alt(onInput, "AT CURSOR-SELECTION");
    const wit = seq("WITH", altPrio(FieldChain, Constant));
    const module = seq("MODULE", FormName, opt(alt(moduleOptions, wit)));
    const moduleStrange = seq(moduleOptions, "MODULE", FormName);

    // obsolete input checks, VALUES and SELECT
    const value = seq(opt("NOT"), altPrio(seq("BETWEEN", Constant, "AND", Constant), Constant));
    const values = seq("VALUES", tok(WParenLeft), value, starPrio(seq(",", value)), tok(ParenRightW));

    const cond = seq(FieldChain, "=", FieldChain);
    const where = seq(cond, starPrio(seq("AND", cond)));
    const into = seq("INTO", FieldChain);
    const send = seq("WHENEVER", opt("NOT"), "FOUND SEND", alt("ERRORMESSAGE", "WARNING"),
                     opt(seq(Integer, opt(seq("WITH", plusPrio(FieldChain))))));
    const select = seq("SELECT * FROM", FieldChain, "WHERE", where, opt(into), opt(send));

    const check = altPrio(values, select);
    const checks = altPrio(seq(check, opt(onInput)), seq(onInput, check));

    const ret = seq("FIELD", FieldChain, opt(altPrio(module, moduleStrange, checks, wit)));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
