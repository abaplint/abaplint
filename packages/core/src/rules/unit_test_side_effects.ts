import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import * as Structures from "../abap/3_structures/structures";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {ABAPObject} from "../objects/_abap_object";
import {StatementNode} from "../abap/nodes";
import {Severity} from "../severity";
import {RiskLevel} from "../abap/4_file_information/_abap_file_information";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";

export class UnitTestSideEffectsConf extends BasicRuleConfig {
  public severity?: Severity = Severity.Warning;
  /** Report SUBMIT, CALL TRANSACTION and CALL FUNCTION ... DESTINATION in FOR TESTING classes */
  public submitAndRfc: boolean = true;
  /** Only check FOR TESTING classes with RISK LEVEL HARMLESS or without RISK LEVEL,
   * classes declared RISK LEVEL CRITICAL or DANGEROUS are not checked */
  public onlyRiskLevelHarmless: boolean = false;
}

/** a reference to one of these names anywhere in the file means the test isolates the database */
const TEST_ENVIRONMENTS = new Set([
  "CL_OSQL_TEST_ENVIRONMENT",
  "IF_OSQL_TEST_ENVIRONMENT",
  "CL_CDS_TEST_ENVIRONMENT",
  "IF_CDS_TEST_ENVIRONMENT",
]);

export class UnitTestSideEffects extends ABAPRule {
  private conf = new UnitTestSideEffectsConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "unit_test_side_effects",
      title: "Unit test side effects",
      shortDescription: `Reports database writes, COMMIT WORK and ROLLBACK WORK in FOR TESTING classes`,
      extendedInformation: `A test that writes to a database table changes data shared with every other user of the system,
ends the LUW of the test run when it commits, and depends on what earlier runs left behind: a test that inserts
fixed keys fails once another user has run it before.

Reported in the implementation of FOR TESTING classes:
INSERT, UPDATE, MODIFY and DELETE on a database table, COMMIT WORK, COMMIT CONNECTION, ROLLBACK WORK,
ROLLBACK CONNECTION, and with the option submitAndRfc SUBMIT, CALL TRANSACTION and CALL FUNCTION ... DESTINATION.

Not reported: statements on internal tables, statements outside FOR TESTING classes, and every statement in a file
that refers to cl_osql_test_environment, if_osql_test_environment, cl_cds_test_environment or
if_cds_test_environment, as the test then redirects the database access to test doubles.
The check of that file is by name only, it does not check that the environment covers the tables written.
DELETE dbtab FROM wa is parsed as an internal table statement and is not reported.

Use cl_osql_test_environment or cl_cds_test_environment, or move the database access behind an interface
that the test replaces with a test double.`,
      tags: [],
      badExample: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA ls_row TYPE zfoo.
    ls_row-id = 1.
    INSERT zfoo FROM ls_row.
    COMMIT WORK.
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    CLASS-DATA go_environment TYPE REF TO if_osql_test_environment.
    CLASS-METHODS class_setup.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD class_setup.
    go_environment = cl_osql_test_environment=>create( VALUE #( ( 'ZFOO' ) ) ).
  ENDMETHOD.
  METHOD test.
    DATA lt_rows TYPE STANDARD TABLE OF zfoo WITH DEFAULT KEY.
    APPEND VALUE #( id = 1 ) TO lt_rows.
    go_environment->insert_test_data( lt_rows ).
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: UnitTestSideEffectsConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): Issue[] {
    const issues: Issue[] = [];
    const structure = file.getStructure();
    if (structure === undefined) {
      return [];
    }

    const testClasses = this.testClassNames(obj);
    if (testClasses.size === 0 || this.usesTestEnvironment(file)) {
      return [];
    }

    let spaghetti: ISpaghettiScope | undefined = undefined;

    for (const implementation of structure.findAllStructures(Structures.ClassImplementation)) {
      const name = implementation.findFirstStatement(Statements.ClassImplementation)
        ?.findFirstExpression(Expressions.ClassName)?.concatTokens().toUpperCase();
      if (name === undefined || testClasses.has(name) === false) {
        continue;
      }

      for (const statement of implementation.findAllStatementNodes()) {
        const message = this.message(statement);
        if (message === undefined) {
          continue;
        }

        // MODIFY x FROM y is also the internal table statement, x must not resolve to a variable
        if (statement.get() instanceof Statements.ModifyDatabase && statement.getChildren().length === 5) {
          const databaseTable = statement.findDirectExpression(Expressions.DatabaseTable);
          if (databaseTable !== undefined) {
            if (spaghetti === undefined) {
              spaghetti = new SyntaxLogic(this.reg, obj).run().spaghetti;
            }
            const start = databaseTable.getFirstToken().getStart();
            const scope = spaghetti.lookupPosition(start, file.getFilename());
            if (scope?.findWriteReference(start) !== undefined) {
              continue;
            }
          }
        }

        issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
      }
    }

    return issues;
  }

  private message(statement: StatementNode): string | undefined {
    const get = statement.get();
    if (get instanceof Statements.InsertDatabase
        || get instanceof Statements.UpdateDatabase
        || get instanceof Statements.ModifyDatabase
        || get instanceof Statements.DeleteDatabase) {
      return "Database table changed in a test class";
    } else if (get instanceof Statements.Commit) {
      return "COMMIT in a test class";
    } else if (get instanceof Statements.Rollback) {
      return "ROLLBACK in a test class";
    } else if (this.conf.submitAndRfc !== true) {
      return undefined;
    } else if (get instanceof Statements.Submit) {
      return "SUBMIT in a test class";
    } else if (get instanceof Statements.CallTransaction) {
      return "CALL TRANSACTION in a test class";
    } else if (get instanceof Statements.CallFunction
        && statement.findDirectExpression(Expressions.Destination) !== undefined) {
      return "Remote function call in a test class";
    }
    return undefined;
  }

  /** names of the FOR TESTING classes defined in any file of the object, upper case */
  private testClassNames(obj: ABAPObject): Set<string> {
    const ret = new Set<string>();
    for (const f of obj.getABAPFiles()) {
      for (const def of f.getInfo().listClassDefinitions()) {
        if (def.isForTesting !== true) {
          continue;
        }
        if (this.conf.onlyRiskLevelHarmless === true
            && (def.riskLevel === RiskLevel.critical || def.riskLevel === RiskLevel.dangerous)) {
          continue;
        }
        ret.add(def.name.toUpperCase());
      }
    }
    return ret;
  }

  private usesTestEnvironment(file: ABAPFile): boolean {
    for (const token of file.getTokens()) {
      if (TEST_ENVIRONMENTS.has(token.getStr().toUpperCase())) {
        return true;
      }
    }
    return false;
  }

}
