import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import * as Expressions from "../abap/2_statements/expressions";
import * as Structures from "../abap/3_structures/structures";
import {SuperConstructorCall} from "../abap/5_syntax/_super_constructor_call";
import {StructureNode} from "../abap/nodes";
import {ABAPFile} from "../abap/abap_file";
import {ABAPObject} from "../objects/_abap_object";
import {EditHelper} from "../edit_helper";

export class SuperConstructorWithoutSuperclassConf extends BasicRuleConfig {
}

export class SuperConstructorWithoutSuperclass extends ABAPRule {
  private conf = new SuperConstructorWithoutSuperclassConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "super_constructor_without_superclass",
      title: "Super constructor call without super class",
      shortDescription: `Reports calls of the super constructor in classes that do not have a super class`,
      extendedInformation: `A class without INHERITING FROM is a direct subclass of the empty root class OBJECT, so the call is not needed.

Classes are skipped if their definition is not part of the same object.

https://help.sap.com/doc/abapdocu_latest_index_htm/latest/en-US/abeninheritance_constructors.htm`,
      tags: [RuleTag.Quickfix],
      badExample: `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.`,
      goodExample: `CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: SuperConstructorWithoutSuperclassConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): Issue[] {
    const issues: Issue[] = [];

    for (const implementation of file.getStructure()?.findAllStructures(Structures.ClassImplementation) || []) {
      if (this.isWithoutSuperclass(implementation, obj) === false) {
        continue;
      }
      for (const statement of implementation.findAllStatementNodes()) {
        if (SuperConstructorCall.isSuperConstructorCall(statement) === true) {
          const message = "The class has no super class, remove the call of SUPER->CONSTRUCTOR";
          const fix = EditHelper.deleteStatement(file, statement);
          issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity, fix));
        }
      }
    }

    return issues;
  }

  /** false if the definition is not found */
  private isWithoutSuperclass(implementation: StructureNode, obj: ABAPObject): boolean {
    const name = implementation.findFirstExpression(Expressions.ClassName)?.concatTokens() || "";
    for (const file of obj.getABAPFiles()) {
      const definition = file.getInfo().getClassDefinitionByName(name);
      if (definition !== undefined) {
        return definition.superClassName === undefined || definition.superClassName.toUpperCase() === "OBJECT";
      }
    }
    return false;
  }

}
