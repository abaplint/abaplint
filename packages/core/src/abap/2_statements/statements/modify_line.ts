import {IStatement} from "./_statement";
import {verNotLang, str, seq, alt, opt, per, star, altPrio, stopBefore, stopBefore1} from "../combi";
import {Source, Color} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class ModifyLine implements IStatement {

  public getMatcher(): IStatementRunnable {
    const onOff = alt("ON", "OFF");
    const eq = seq("=", Source);

    const form = seq(alt("INVERSE", "INPUT", "COLOR", "HOTSPOT"), opt(alt(eq, onOff)));

    const from = seq(Source, "FROM", Source);
    const first = altPrio(from, Source);
    // the list ends at the next addition, a field with the name of an addition is possible in front of FROM
    const next = altPrio(from, seq(stopBefore("LINE", "VALUE"),
                                   stopBefore("LINE", "FORMAT"),
                                   stopBefore("FIELD", "FORMAT"),
                                   stopBefore("OF", "PAGE"),
                                   stopBefore("OF", "CURRENT"),
                                   stopBefore1("INDEX"),
                                   Source));
    const value = seq("FIELD VALUE", first, star(next));
    const format = seq("FIELD FORMAT", Source, opt(form));
    const lineValue = seq("LINE VALUE FROM", Source);
    const index = seq("INDEX", Source);
    const page = seq("OF PAGE", Source);
    const ocp = str("OF CURRENT PAGE");
    const intensified = seq("INTENSIFIED", onOff);
    const intensifiedOpt = seq("INTENSIFIED", opt(onOff));
    const inputOpt = seq("INPUT", opt(alt(eq, onOff)));
    const inverseOpt = seq("INVERSE", opt(alt(eq, onOff)));
    const lineFormat = seq("LINE FORMAT",
                           per(inputOpt, inverseOpt, "RESET", intensifiedOpt, Color));

    const options = per(index, value, format, page, lineFormat, lineValue, ocp, intensified, Color);

    const ret = seq("MODIFY",
                    altPrio("CURRENT LINE",
                            seq("LINE", Source)),
                    opt(options));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
