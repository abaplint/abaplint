import {IStatement} from "./_statement";
import {seq, opt, alt, per, optPrio, altPrio, verLang, verNotLang} from "../combi";
import {Target, Source, ExceptionName, MessageSource, MessageSourceSource, Dynamic} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {LanguageVersion} from "../../../version";

export class Message implements IStatement {

  public getMatcher(): IStatementRunnable {
    const like = seq("DISPLAY LIKE", Source);
    const into = seq("INTO", Target);
    // RAISING addition blocked in KeyUser
    const raising = verNotLang(LanguageVersion.KeyUser, seq("RAISING", ExceptionName));

    const options = per(like, into, raising);

    const type = seq("TYPE", Source);

    // an operand of WITH can also be in parentheses without blanks, "WITH (lv_name)"
    const withSource = altPrio(MessageSourceSource, Dynamic);

    const sou = altPrio(options, withSource);
    const sourc = alt(sou,
                      seq(withSource, sou),
                      seq(withSource, withSource, sou),
                      seq(withSource, withSource, withSource, options));

    const mwith = seq("WITH", withSource, opt(sourc));

    const foo = seq(MessageSource, opt(options), opt(mwith));
    const text = seq(MessageSourceSource, type, optPrio(like), optPrio(raising));

    const cloud1 = seq(opt(seq("WITH", Source, opt(Source), opt(Source), opt(Source))), altPrio(into, raising));
    const cloud2 = seq(altPrio(into, raising), opt(seq("WITH", Source, opt(Source), opt(Source), opt(Source))));
    const cloud = seq(MessageSource, alt(cloud1, cloud2));

    const ret = seq("MESSAGE", altPrio(
      verNotLang(LanguageVersion.Cloud, foo),
      verNotLang(LanguageVersion.Cloud, text),
      verLang(LanguageVersion.Cloud, cloud),
    ));

    return ret;
  }

}