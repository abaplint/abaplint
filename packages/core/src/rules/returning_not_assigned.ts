import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {StatementNode, StructureNode} from "../abap/nodes";
import {TypedIdentifier, IdentifierMeta} from "../abap/types/_typed_identifier";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {ObjectAnalysis, OccurrenceKind, Procedure, ifBranches, isReferenceType} from "./_procedure_analysis";

export class ReturningNotAssignedConf extends BasicRuleConfig {
  /** Report methods that never mention their RETURNING parameter */
  public neverAssigned: boolean = true;
  /** Report a missing ELSE or WHEN OTHERS, when all other branches assign the returned reference */
  public missingBranch: boolean = true;
}

export class ReturningNotAssigned implements IRule {
  private reg: IRegistry;
  private conf = new ReturningNotAssignedConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "returning_not_assigned",
      title: "RETURNING parameter not assigned",
      shortDescription: `Reports methods that do not assign their RETURNING parameter`,
      extendedInformation: `The caller gets an initial value it cannot tell from a real result, for a reference the
runtime error follows in the caller, far from the cause.

neverAssigned: the method has statements, but none of them mentions the RETURNING parameter.

missingBranch: the RETURNING parameter is a reference, and the last statement of the method is an IF with ELSEIF but
without ELSE, or a CASE without WHEN OTHERS, where every branch assigns the parameter or raises an exception.
The caller gets an unbound reference for every other value. Raise an exception in the missing branch, or add an
empty one if the unbound reference is intended.

Not reported: methods without statements, with a single method call, or with nothing but RETURN, ASSERT, RAISE, MESSAGE,
CLEAR and declarations, methods of test classes, lookups that return an unbound reference if nothing is found, AMDP and kernel methods.
Objects with syntax errors, and methods with macros or dynamic parts are skipped.`,
      tags: [],
      badExample: `CLASS lcl_factory DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS create IMPORTING type TYPE string RETURNING VALUE(result) TYPE REF TO object.
ENDCLASS.
CLASS lcl_factory IMPLEMENTATION.
  METHOD create.
    CASE type.
      WHEN 'A'.
        CREATE OBJECT result TYPE lcl_factory.
      WHEN 'B'.
        CREATE OBJECT result TYPE lcl_factory.
    ENDCASE.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl_factory DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS create IMPORTING type TYPE string RETURNING VALUE(result) TYPE REF TO object.
ENDCLASS.
CLASS lcl_factory IMPLEMENTATION.
  METHOD create.
    CASE type.
      WHEN 'A'.
        CREATE OBJECT result TYPE lcl_factory.
      WHEN 'B'.
        CREATE OBJECT result TYPE lcl_factory.
      WHEN OTHERS.
        ASSERT 1 = 2.
    ENDCASE.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ReturningNotAssignedConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    const analysis = ObjectAnalysis.run(this.reg, obj);
    if (analysis === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    for (const procedure of analysis.procedures) {
      if (procedure.supported === false || !(procedure.structure.get() instanceof Structures.Method)
          || procedure.statements[0].findDirectTokenByText("BY") !== undefined) {
        continue;
      }
      const returning = this.findReturning(procedure);
      if (returning === undefined) {
        continue;
      }

      const name = returning.getName();
      if (this.isMentioned(procedure, name) === false) {
        if (this.conf.neverAssigned !== false && this.isPlaceholder(procedure) === false) {
          const message = `RETURNING parameter "${name}" is never assigned`;
          issues.push(Issue.atStatement(procedure.file, procedure.statements[0], message, this.getMetadata().key, this.conf.severity));
        }
        continue;
      }

      const branching = this.conf.missingBranch !== false && isReferenceType(returning.getType())
        ? this.findMissingBranch(procedure, returning) : undefined;
      if (branching !== undefined) {
        const missing = branching.get() instanceof Statements.Case ? "WHEN OTHERS" : "ELSE";
        const message = `RETURNING parameter "${name}" is not assigned if no branch matches, add ${missing}`;
        issues.push(Issue.atStatement(procedure.file, branching, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

////////////////////////////////////////

  /** undefined if there is none, or the method is in a test class */
  private findReturning(procedure: Procedure): TypedIdentifier | undefined {
    let returning: TypedIdentifier | undefined = undefined;
    const last = procedure.statements[procedure.statements.length - 1];
    let scope = procedure.analysis.spaghetti.lookupPosition(last.getStart(), procedure.file.getFilename());
    while (scope !== undefined) {
      const identifier = scope.getIdentifier();
      if (identifier.stype === ScopeType.Method) {
        returning = Object.values(scope.getData().vars).find(v => v.getMeta().includes(IdentifierMeta.MethodReturning));
      } else if (identifier.stype === ScopeType.ClassImplementation) {
        return scope.findClassDefinition(identifier.sname)?.isForTesting() ? undefined : returning;
      }
      scope = scope.getParent();
    }
    return returning;
  }

  private isMentioned(procedure: Procedure, name: string): boolean {
    const upper = name.toUpperCase();
    return procedure.statements.some(s => procedure.tokensOf(s).some(t => t.getStr().replace(/^!/, "").toUpperCase() === upper));
  }

  /** nothing to do, eg. for the optional methods of an interface, or a single call, which can raise "not supported" */
  private isPlaceholder(procedure: Procedure): boolean {
    const work = procedure.statements.slice(1, -1).filter(s => {
      const type = s.get();
      return !(type instanceof Statements.Return
        || type instanceof Statements.Assert
        || type instanceof Statements.Raise
        || type instanceof Statements.Message
        || type instanceof Statements.Data
        || type instanceof Statements.Constant
        || type instanceof Statements.FieldSymbol
        || type instanceof Statements.Type
        || type instanceof Statements.Clear);
    });
    return work.length === 0 || (work.length === 1 && work[0].get() instanceof Statements.Call);
  }

  /** the IF or CASE statement at the end of the method */
  private findMissingBranch(procedure: Procedure, returning: TypedIdentifier): StatementNode | undefined {
    const variable = procedure.private(returning);
    const contents = procedure.structure.findDirectStructure(Structures.Body)?.getChildren() || [];
    const last = contents[contents.length - 1]?.getChildren()[0];
    if (variable === undefined || !(last instanceof StructureNode)) {
      return undefined;
    }
    const start = last.getFirstStatement();
    const bodies = this.branches(last);
    if (start === undefined || bodies === undefined
        || variable.occurrences.some(o => o.index <= procedure.index(start))) {
      return undefined;
    }

    let assigned = 0;
    for (const body of bodies) {
      const statements = (body?.getChildren() || []).map(c => c.getChildren()[0]).filter(c => c instanceof StatementNode);
      if (variable.occurrences.some(o => o.kind === OccurrenceKind.Write && statements.includes(o.statement))) {
        assigned++;
      } else if (statements.some(s => s.get() instanceof Statements.Raise) === false) {
        return undefined;
      }
    }
    return assigned >= 2 ? start : undefined;
  }

  /** the bodies of the branches, undefined if there is only one, or an ELSE or WHEN OTHERS */
  private branches(structure: StructureNode): (StructureNode | undefined)[] | undefined {
    if (structure.get() instanceof Structures.If) {
      const branches = ifBranches(structure);
      return branches === undefined || branches.some(b => b.statement.get() instanceof Statements.Else)
        ? undefined : branches.map(b => b.body);
    } else if (structure.get() instanceof Structures.Case) {
      const whens = structure.findDirectStructures(Structures.When);
      return whens.some(w => w.findDirectStatement(Statements.WhenOthers) !== undefined)
        ? undefined : whens.map(w => w.findDirectStructure(Structures.Body));
    }
    return undefined;
  }

}
