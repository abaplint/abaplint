import {IStatement} from "./_statement";
import {alt, altPrio, opt, optPrio, per, plus, plusPrio, seq, ver, AlsoIn} from "../combi";
import {EMLEntityPath, EntityAssociation, NamespaceSimpleName, SimpleName, Source, Target} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {Release} from "../../../version";

export class ModifyEntities implements IStatement {

  public getMatcher(): IStatementRunnable {
    const withh = seq("WITH", Source);
    const fieldsWith = seq("FIELDS (", plus(SimpleName), ")", withh);
    const by = seq("BY", EMLEntityPath);
    const relating = seq("RELATING TO", NamespaceSimpleName, "BY", NamespaceSimpleName);

    const setFieldsWith = seq("SET FIELDS", withh);
    const autoFillCid = seq("AUTO FILL CID", altPrio(withh, fieldsWith, setFieldsWith));

    const execute = seq("EXECUTE", NamespaceSimpleName, altPrio(seq("FROM", Source), autoFillCid), opt(seq("REQUEST", Source)));
    const create = seq("CREATE", opt(by), "FROM", Source, opt(relating));
    const updateFrom = seq("UPDATE FROM", Source, opt(relating));
    const deleteFrom = seq("DELETE FROM", Source);
    const updateFields = seq("UPDATE", fieldsWith);
    const updateSetFields = seq("UPDATE", setFieldsWith);
    const createFields = seq("CREATE", opt(by), altPrio(autoFillCid, fieldsWith, setFieldsWith));

    const operation = alt(
      updateSetFields,
      updateFields,
      deleteFrom,
      updateFrom,
      create,
      execute,
      createFields);

    const failed = seq("FAILED", Target);
    const result = seq("RESULT", Target);
    const mapped = seq("MAPPED", Target);
    const reported = seq("REPORTED", Target);

    const end = optPrio(per(failed,
                            result,
                            mapped,
                            reported));

    const entities = seq(optPrio("AUGMENTING"), "ENTITIES OF", NamespaceSimpleName,
                         optPrio(altPrio("IN LOCAL MODE", seq(opt("FORWARDING"), "PRIVILEGED"))),
                         plusPrio(seq("ENTITY", NamespaceSimpleName, plus(operation))));

    const dynamic = seq("ENTITIES",
                        optPrio(altPrio("IN LOCAL MODE", seq(opt("FORWARDING"), "PRIVILEGED"))),
                        "OPERATIONS", Source);

    const entity = seq("ENTITY",
                       opt("IN LOCAL MODE"),
                       alt(NamespaceSimpleName, EntityAssociation),
                       plus(operation));

    return ver(Release.v754, seq("MODIFY", alt(entities, dynamic, entity), end), {also: AlsoIn.OpenABAP});
  }

}
