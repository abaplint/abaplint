import {seq, opt, alt, per, Expression, altPrio, optPrio, plusPrio, plus, ver, AlsoIn} from "../combi";
import {Constant, TypeName, Integer, EntityAssociation, SimpleFieldChain2} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {FieldChain} from "./field_chain";
import {TypeTableKey} from "./type_table_key";
import {Release} from "../../../version";
import {derivedTypesAlt} from "./_derived_types";

export class TypeTable extends Expression {
  public getRunnable(): IStatementRunnable {
    const header = "WITH HEADER LINE";
    const initial = seq("INITIAL SIZE", altPrio(Constant, SimpleFieldChain2));

    const generic = seq(opt(alt("STANDARD", "HASHED", "INDEX", "SORTED", "ANY")), "TABLE");

    const normal1 = seq(opt(alt("STANDARD", "HASHED", "INDEX", "SORTED", "ANY")),
                        "TABLE OF",
                        optPrio("REF TO"),
                        TypeName);

    const likeType = seq(opt(alt("STANDARD", "HASHED", "INDEX", "SORTED", "ANY")),
                         "TABLE OF",
                         optPrio("REF TO"),
                         FieldChain,
                         opt(per(header, initial, plusPrio(TypeTableKey))),
                         optPrio("VALUE IS INITIAL"));

    const rangeType = seq("RANGE OF", TypeName, optPrio(header), optPrio(initial), optPrio("VALUE IS INITIAL"));
    const rangeLike = seq("RANGE OF", FieldChain, optPrio(header), optPrio(initial), optPrio("VALUE IS INITIAL"));

    // a maximum of 15 secondary table keys can be defined
    // "WITH" is not allowed as a field name in keys
    const typetable = alt(generic, seq(normal1,
                                       alt(opt(per(header, initial, plusPrio(TypeTableKey))),
                                           seq(plus(TypeTableKey), optPrio(initial))), optPrio("VALUE IS INITIAL")));

    const occurs = seq("OCCURS", altPrio(Integer, FieldChain));

    const entity = alt(TypeName, EntityAssociation);

    const derivedTypes = derivedTypesAlt(
      ver(Release.v773, seq("ACTION IMPORT", entity), {also: AlsoIn.OpenABAP}),
      ver(Release.v774, seq("READ LINK", entity), {also: AlsoIn.OpenABAP}),
      ver(Release.v787, seq("EVENT", entity), {also: AlsoIn.OpenABAP}),
    );

    const derived = ver(Release.v770, seq("TABLE FOR", derivedTypes, optPrio("VALUE IS INITIAL")),
                        {also: AlsoIn.OpenABAP});

    const oldType = seq(opt("REF TO"), TypeName, alt(seq(occurs, opt(header)), header));
    const oldLike = seq(opt("REF TO"), FieldChain, alt(seq(occurs, opt(header)), header));

    const typeLine = seq("LINE OF", TypeName, occurs, header);

    const ret = altPrio(
      seq(occurs, opt(header)),
      seq("LIKE", alt(oldLike, likeType, rangeLike, typeLine)),
      seq("TYPE", alt(oldType, typetable, rangeType, typeLine, derived)));

    return ret;
  }

}
