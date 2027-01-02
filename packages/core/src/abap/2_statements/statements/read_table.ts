import {IStatement} from "./_statement";
import {seq, alt, opt, altPrio, optPrio, plus, per, ver, AlsoIn, verNotLang, stopBefore, stopBeforeAddition} from "../combi";
import {Field, Source, Dynamic, FieldSub, ComponentCompareSimple, ReadTableTarget, ComponentCond, SimpleSource2, FieldOffset, FieldLength, ComponentAttribute} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {Release, LanguageVersion} from "../../../version";
import {TransportingFields} from "../expressions/transporting_fields";

export class ReadTable implements IStatement {

  public getMatcher(): IStatementRunnable {
    // a component can have an offset and length, TRANSPORTING and the result end the list
    const field = seq(FieldSub, opt(FieldOffset), opt(FieldLength));
    const component = seq(stopBeforeAddition("TRANSPORTING", "INTO", "ASSIGNING"), stopBefore("REFERENCE", "INTO"),
                          alt(field, ComponentAttribute));
    const comparing = seq("COMPARING", alt(plus(component), plus(Dynamic)));

    const index = seq("INDEX", Source);

    // Dynamic key name or dynamic component name blocked in KeyUser
    const components = seq(verNotLang(LanguageVersion.KeyUser, alt(Field, Dynamic)), "COMPONENTS", ComponentCompareSimple);

    const key = seq(altPrio("WITH KEY", "WITH TABLE KEY"),
                    alt(ComponentCompareSimple,
                        components,
                        seq(optPrio("="), Source)));

    const using = seq("USING KEY", alt(Field, verNotLang(LanguageVersion.KeyUser, Dynamic)));

    const from = seq("FROM", Source);

    const transporting = seq("TRANSPORTING", altPrio("ALL FIELDS", "NO FIELDS", TransportingFields));
    const common = [ReadTableTarget, comparing, "CASTING", transporting, "BINARY SEARCH"] as const;

    // https://help.sap.com/doc/abapdocu_816_index_htm/8.16/en-US/ABAPREAD_TABLE_WHERE.html
    // the result is expected in front of WHERE, which ends the statement, dynamic WHERE blocked in KeyUser
    const where = ver(Release.v913, seq(alt(seq(using, ReadTableTarget), seq(ReadTableTarget, opt(using))),
                                        "WHERE", alt(ComponentCond, verNotLang(LanguageVersion.KeyUser, Dynamic))));

    const perm = alt(per(alt(index, from), using, ...common),
                     per(key, ...common),
                     per(...common),
                     where);

    return seq("READ TABLE",
               alt(SimpleSource2, ver(Release.v740sp02, Source, {also: AlsoIn.OpenABAP})),
               opt(perm));
  }

}