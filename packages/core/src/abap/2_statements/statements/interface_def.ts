import {IStatement} from "./_statement";
import {Release} from "../../../version";
import {seq, opt, alt, ver, plus, AlsoIn} from "../combi";
import {InterfaceName, DataValue, AbstractMethods, FinalMethods} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";

export class InterfaceDef implements IStatement {

  public getMatcher(): IStatementRunnable {
    const dataValues = seq("DATA VALUES", plus(DataValue));

    // each addition once, in any order. The first match is used, and FINAL and METHODS can also be names behind
    // ABSTRACT METHODS and vice versa, so the variants with the most additions come first
    const both = (a: IStatementRunnable | typeof AbstractMethods, b: IStatementRunnable | typeof AbstractMethods) =>
      alt(seq(a, b), seq(b, a), a, b);
    const named = alt(seq(AbstractMethods, both(FinalMethods, dataValues)),
                      seq(FinalMethods, both(AbstractMethods, dataValues)),
                      seq(dataValues, both(AbstractMethods, FinalMethods)),
                      AbstractMethods,
                      FinalMethods,
                      dataValues);

    const all = seq(alt("ALL METHODS ABSTRACT",
                        "ALL METHODS FINAL",
                        ver(Release.v740sp02, "PARTIALLY IMPLEMENTED", {also: AlsoIn.OpenABAP})),
                    opt(dataValues));

    return seq("INTERFACES", InterfaceName, opt(alt(named, all)));
  }

}
