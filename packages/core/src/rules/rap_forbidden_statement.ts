import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {StatementNode} from "../abap/nodes";
import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {Class} from "../objects";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";

const HANDLER = "CL_ABAP_BEHAVIOR_HANDLER";
const SAVER = "CL_ABAP_BEHAVIOR_SAVER";

/** saver methods of the early save phase, the other methods of a saver belong to the late save phase or are helpers */
const EARLY_SAVE = new Set(["FINALIZE", "CHECK_BEFORE_SAVE", "CLEANUP_FINALIZE"]);

export class RapForbiddenStatementConf extends BasicRuleConfig {
}

export class RapForbiddenStatement implements IRule {
  private reg: IRegistry;
  private conf = new RapForbiddenStatementConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "rap_forbidden_statement",
      title: "Forbidden statement in RAP handler or saver",
      shortDescription: `Reports statements that are not allowed in RAP behavior handler and saver classes`,
      extendedInformation: `The RAP framework owns the transaction while a behavior implementation runs. Statements that end the
transaction, leave the program or process screens are not allowed there, most of them end in a runtime error.

Reported in methods of classes inheriting from cl_abap_behavior_handler or cl_abap_behavior_saver, directly or via
other classes:
* COMMIT WORK, ROLLBACK WORK and COMMIT ENTITIES
* SUBMIT, CALL TRANSACTION and LEAVE
* CALL SCREEN, CALL SELECTION-SCREEN, CALL DIALOG, SET SCREEN, SUPPRESS DIALOG, STOP, WRITE to a list,
and MESSAGE without INTO or RAISING
* CALL FUNCTION IN BACKGROUND TASK
* CALL FUNCTION IN UPDATE TASK in handlers, and in the saver methods finalize, check_before_save and
cleanup_finalize, it is allowed in the late save phase

Not reported: the same statements in other classes called by the handler or saver, and in classes inheriting from
cl_abap_behavior_event_handler.

https://github.com/SAP-samples/abap-cheat-sheets/blob/main/08_EML_ABAP_for_RAP.md
https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abapinvalid_stmts_in_rap_methods.html`,
      tags: [],
      badExample: `CLASS lcl_saver DEFINITION INHERITING FROM cl_abap_behavior_saver.
  PROTECTED SECTION.
    METHODS save REDEFINITION.
ENDCLASS.
CLASS lcl_saver IMPLEMENTATION.
  METHOD save.
    COMMIT WORK.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl_saver DEFINITION INHERITING FROM cl_abap_behavior_saver.
  PROTECTED SECTION.
    METHODS save REDEFINITION.
ENDCLASS.
CLASS lcl_saver IMPLEMENTATION.
  METHOD save.
    CALL FUNCTION 'Z_SAVE' IN UPDATE TASK.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: RapForbiddenStatementConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const issues: Issue[] = [];
    for (const file of obj.getABAPFiles()) {
      for (const implementation of file.getStructure()?.findAllStructures(Structures.ClassImplementation) || []) {
        const className = implementation.findFirstExpression(Expressions.ClassName)?.concatTokens();
        const base = className === undefined ? undefined : this.findBase(obj, className);
        if (base === undefined) {
          continue;
        }
        for (const method of implementation.findAllStructures(Structures.Method)) {
          const methodName = method.findFirstExpression(Expressions.MethodName)?.concatTokens().toUpperCase() || "";
          const updateTask = base === SAVER && EARLY_SAVE.has(methodName) === false;
          for (const statement of method.findAllStatementNodes()) {
            const name = this.forbidden(statement, updateTask);
            if (name !== undefined) {
              const message = `${name} is not allowed in a RAP behavior ${base === SAVER ? "saver" : "handler"}`;
              issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
            }
          }
        }
      }
    }
    return issues;
  }

////////////////////////////////////////

  /** the RAP base class the class inherits from, local classes hide global classes */
  private findBase(obj: ABAPObject, className: string): string | undefined {
    const visited = new Set<string>();
    let current: string | undefined = className.toUpperCase();
    while (current !== undefined && visited.has(current) === false) {
      if (current === HANDLER || current === SAVER) {
        return current;
      }
      visited.add(current);
      current = this.superClass(obj, current)?.toUpperCase();
    }
    return undefined;
  }

  private superClass(obj: ABAPObject, name: string): string | undefined {
    for (const file of obj.getABAPFiles()) {
      const local = file.getInfo().getClassDefinitionByName(name);
      if (local !== undefined) {
        return local.superClassName;
      }
    }
    const global = this.reg.getObject("CLAS", name);
    return global instanceof Class ? global.getClassDefinition()?.superClassName : undefined;
  }

  /** the name of the statement for the message, undefined if it is allowed */
  private forbidden(statement: StatementNode, updateTask: boolean): string | undefined {
    const type = statement.get();
    if (type instanceof Statements.Commit) {
      return statement.findDirectTokenByText("WORK") ? "COMMIT WORK" : undefined;
    } else if (type instanceof Statements.Rollback) {
      return statement.findDirectTokenByText("WORK") ? "ROLLBACK WORK" : undefined;
    } else if (type instanceof Statements.CommitEntities) {
      return statement.findDirectTokenByText("END") ? undefined : "COMMIT ENTITIES";
    } else if (type instanceof Statements.Submit) {
      return "SUBMIT";
    } else if (type instanceof Statements.CallTransaction) {
      return "CALL TRANSACTION";
    } else if (type instanceof Statements.Leave) {
      return "LEAVE";
    } else if (type instanceof Statements.CallScreen) {
      return "CALL SCREEN";
    } else if (type instanceof Statements.CallSelectionScreen) {
      return "CALL SELECTION-SCREEN";
    } else if (type instanceof Statements.CallDialog) {
      return "CALL DIALOG";
    } else if (type instanceof Statements.SetScreen) {
      return "SET SCREEN";
    } else if (type instanceof Statements.SuppressDialog) {
      return "SUPPRESS DIALOG";
    } else if (type instanceof Statements.Stop) {
      return "STOP";
    } else if (type instanceof Statements.Write) {
      return statement.findDirectTokenByText("TO") ? undefined : "WRITE";
    } else if (type instanceof Statements.Message) {
      return statement.findDirectTokenByText("INTO") || statement.findDirectTokenByText("RAISING")
        ? undefined : "MESSAGE without INTO";
    } else if (type instanceof Statements.CallFunction && statement.findDirectTokenByText("TASK")) {
      if (statement.findDirectTokenByText("BACKGROUND")) {
        return "CALL FUNCTION IN BACKGROUND TASK";
      } else if (statement.findDirectTokenByText("UPDATE") && updateTask === false) {
        return "CALL FUNCTION IN UPDATE TASK";
      }
    }
    return undefined;
  }

}
