import {ver, seq, tok, altPrio, optPrio, regex, Expression, starPrio, star, plusPrio, AlsoIn} from "../combi";
import {WParenLeftW, WParenRightW, WDashW, ParenLeftW, WPlus, WPlusW, Dash, ParenRightW, ParenLeft} from "../../1_lexer/tokens";
import {CondBody, SwitchBody, ComponentChain, FieldChain, ReduceBody, TypeNameOrInfer, Cast,
  MethodCallChain, ArithOperator, Cond, Constant, StringTemplate, ConvBody, CorrespondingBody, ValueBody, FilterBody, Arrow, Let,
  FieldOffset, FieldLength, TableBody} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {TextElement} from "./text_element";
import {AttributeChain} from "./attribute_chain";
import {Dereference} from "./dereference";
import {dynAttr, dynComp} from "./_dynamic_access";

// todo, COND and SWITCH are quite similar?

// this class is used quite often, so its nice to have the differentiating tokens part of it

export class Source extends Expression {
  public getRunnable(): IStatementRunnable {
    const comp = seq(tok(Dash), ComponentChain);
    const attr = seq(Arrow, AttributeChain);
    const deref = optPrio(ver(Release.v756, Dereference));

// below v756 "->*" directly after a functional method call is a syntax error, CAST can be dereferenced
    const dynChain = star(seq(altPrio(dynAttr(), dynComp()), optPrio(Dereference)));

// the data object behind "->*": a component, an offset and length, or an attribute if it is a reference itself
    const dereferenced = seq(plusPrio(Dereference),
                             optPrio(altPrio(comp,
                                             attr,
                                             TableBody,
                                             seq(FieldOffset, optPrio(FieldLength)),
                                             FieldLength)));
// a dynamic name is possible behind a reference only, "->*-ref->(name)" but not "->*-(name)"
    const castDeref = seq(Cast, dereferenced, optPrio(seq(dynAttr(), optPrio(Dereference), dynChain)));

    const afterMethod = seq(optPrio(altPrio(attr, comp)), optPrio(ver(Release.v756, dereferenced)), dynChain);
    const method = seq(MethodCallChain, afterMethod);
// tried before castDeref, which would leave the parentheses of the call
    const castDerefMethod = seq(new MethodCallChain(true), afterMethod);

    const rparen = tok(WParenRightW);
    const rparenNoSpace = altPrio(tok(ParenRightW), tok(WParenRightW));
    const lparenNoSpace = altPrio(tok(ParenLeft), tok(ParenLeftW));

// paren used for eg. "( 2 + 1 ) * 4"
    const paren = seq(tok(WParenLeftW),
                      Source,
                      rparen);

    const after = seq(altPrio("&", "&&", ArithOperator), Source);

    const bool = seq(altPrio(ver(Release.v702, regex(/^BOOLC$/i), {also: AlsoIn.OpenABAP}),
                             ver(Release.v740sp08, regex(/^XSDBOOL$/i), {also: AlsoIn.OpenABAP})),
                     tok(ParenLeftW),
                     Cond,
                     ")");

// the bool parameter of boolx( ) is a logical expression, the parameters can come in any order
    const boolxBool = seq("BOOL", "=", Cond);
    const boolxBit = seq("BIT", "=", Source);
    const boolx = ver(Release.v702, seq(regex(/^BOOLX$/i),
                                        tok(ParenLeftW),
                                        altPrio(seq(boolxBool, optPrio(boolxBit)), seq(boolxBit, boolxBool)),
                                        ")"));

// "bit-set" is lexed as three tokens, without space around the dash
    const bitSet = ver(Release.v702, seq(regex(/^BIT$/i),
                                         tok(Dash),
                                         regex(/^SET$/i),
                                         tok(ParenLeftW),
                                         optPrio(seq("VAL", "=")),
                                         Source,
                                         ")"));

// BIT-NOT can be repeated, "BIT-NOT BIT-NOT a"
    const bitNots = plusPrio("BIT-NOT");
    const prefix = altPrio(tok(WPlus), bitNots);

    const old = seq(optPrio(prefix), altPrio(Constant,
                                             StringTemplate,
                                             TextElement,
                                             bool,
                                             boolx,
                                             bitSet,
                                             castDerefMethod,
                                             castDeref,
                                             method,
                                             seq(FieldChain, deref),
                                             paren),
                    optPrio(after));

    const corr = ver(Release.v740sp05, seq("CORRESPONDING",
                                           TypeNameOrInfer,
                                           tok(ParenLeftW),
                                           CorrespondingBody,
                                           rparen,
                                           optPrio(after)), {also: AlsoIn.OpenABAP});

    const conv = ver(Release.v740sp02, seq("CONV",
                                           TypeNameOrInfer,
                                           lparenNoSpace,
                                           ConvBody,
                                           rparenNoSpace,
                                           optPrio(after)), {also: AlsoIn.OpenABAP});

    const swit = ver(Release.v740sp02, seq("SWITCH",
                                           TypeNameOrInfer,
                                           tok(ParenLeftW),
                                           SwitchBody,
                                           rparenNoSpace,
                                           optPrio(after)), {also: AlsoIn.OpenABAP});

    const value = ver(Release.v740sp02, seq("VALUE",
                                            TypeNameOrInfer,
                                            tok(ParenLeftW),
                                            ValueBody,
                                            rparenNoSpace,
                                            optPrio(after)), {also: AlsoIn.OpenABAP});

    const cond = ver(Release.v740sp02, seq("COND",
                                           TypeNameOrInfer,
                                           tok(ParenLeftW),
                                           CondBody,
                                           rparenNoSpace,
                                           optPrio(after)), {also: AlsoIn.OpenABAP});

    const reff = ver(Release.v740sp02, seq("REF",
                                           TypeNameOrInfer,
                                           tok(ParenLeftW),
                                           Source,
                                           optPrio(altPrio("OPTIONAL", seq("DEFAULT", Source))),
                                           rparen), {also: AlsoIn.OpenABAP});

    const exact = ver(Release.v740sp02, seq("EXACT",
                                            TypeNameOrInfer,
                                            tok(ParenLeftW),
                                            optPrio(Let),
                                            Source,
                                            rparen,
                                            optPrio(after)), {also: AlsoIn.OpenABAP});

    const filter = ver(Release.v740sp08,
                       seq("FILTER",
                           TypeNameOrInfer,
                           tok(ParenLeftW),
                           FilterBody,
                           rparen), {also: AlsoIn.OpenABAP});

    const reduce = ver(Release.v740sp08,
                       seq("REDUCE",
                           TypeNameOrInfer,
                           tok(ParenLeftW),
                           ReduceBody,
                           rparen,
                           optPrio(after)), {also: AlsoIn.OpenABAP});

    const prefix1 = altPrio(tok(WDashW), tok(WPlusW));

// a reference is not possible as the operand of BIT-NOT
    const negated = seq(bitNots, altPrio(filter, corr, conv, value, cond, exact, swit, reduce));

    const ret = seq(starPrio(prefix1),
                    altPrio(filter, reff, corr, conv, value, cond, exact, swit, reduce, negated, old));

    return ret;
  }
}