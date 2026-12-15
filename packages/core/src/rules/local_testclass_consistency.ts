import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {Class} from "../objects";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {InfoClassDefinition} from "../abap/4_file_information/_abap_file_information";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {Release} from "../version";

export class LocalTestclassConsistencyConf extends BasicRuleConfig {
  /** Checks that a local test class with DURATION or RISK LEVEL, which is not ABSTRACT,
   * has a method FOR TESTING, own or inherited from a local superclass. Off by default, as a test double or
   * helper class that carries DURATION or RISK LEVEL is reported too */
  public checkTestMethods: boolean = false;
  /** Reports ABAP Unit fixture methods declared FOR TESTING */
  public checkFixtureMethods: boolean = false;
}

export class LocalTestclassConsistency extends ABAPRule {

  private conf = new LocalTestclassConsistencyConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "local_testclass_consistency",
      title: "Local testclass consistency",
      shortDescription: `Checks that local test classes are placed in the test include, and class unit test flag is set`,
      extendedInformation: `Option checkTestMethods, off by default: a local test class with DURATION or RISK LEVEL, which is not ABSTRACT,
must have a method FOR TESTING. Such a class, often left over when tests are copied or removed,
shows up as an error in the ABAP Unit run.

Not reported: classes FOR TESTING without DURATION and RISK LEVEL (test doubles and helpers), ABSTRACT classes,
and classes that inherit a method FOR TESTING from a local superclass. If the superclass cannot be resolved, nothing is reported.

Option checkFixtureMethods, off by default: SETUP, TEARDOWN, CLASS_SETUP and CLASS_TEARDOWN are called by ABAP Unit
before or after tests. Declare them without FOR TESTING.`,
      tags: [RuleTag.Syntax],
      badExample: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.`,
      goodExample: `CLASS ltcl_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
    METHODS test FOR TESTING.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: LocalTestclassConsistencyConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: IObject) {
    const issues: Issue[] = [];

    if (this.conf.checkTestMethods === true) {
      issues.push(...this.checkTestMethods(file, obj));
    }

    if (this.conf.checkFixtureMethods === true) {
      for (const c of file.getInfo().listClassDefinitions()) {
        if (c.isLocal === false || c.isForTesting === false) {
          continue;
        }
        for (const method of c.methods) {
          if (method.isForTesting && ["SETUP", "TEARDOWN", "CLASS_SETUP", "CLASS_TEARDOWN"].includes(method.name.toUpperCase())) {
            const message = "Fixture method \"" + method.name + "\" should not be declared FOR TESTING";
            issues.push(Issue.atIdentifier(method.identifier, message, this.getMetadata().key, this.conf.severity));
          }
        }
      }
    }

    if (this.reg.getConfig().getRelease() === Release.v700) {
      // 700 does not have testclass includes
      return issues;
    }

    if (!(obj instanceof Class)) {
      return issues;
    }

    for (const c of file.getInfo().listClassDefinitions()) {
      if (c.isLocal && c.isForTesting && !file.getFilename().includes(".testclasses.abap")) {
        const message = "Place local testclass \"" + c.name + "\" in the testclass include";
        const issue = Issue.atIdentifier(c.identifier, message, this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }
    }

    if (file.getFilename().includes(".testclasses.") === true
        && obj.getTestclassFile() !== undefined
        && obj.getXML()?.includes("<WITH_UNIT_TESTS>X</WITH_UNIT_TESTS>") === false) {
      const id = obj.getIdentifier();
      if (id) {
        const message = "Has testclass, but XML does not set <WITH_UNIT_TESTS>";
        const issue = Issue.atIdentifier(id, message, this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }
    }

    if (file.getFilename() === obj.getMainABAPFile()?.getFilename()
        && obj.getTestclassFile() === undefined
        && obj.getXML()?.includes("<WITH_UNIT_TESTS>X</WITH_UNIT_TESTS>") === true) {
      const id = obj.getIdentifier();
      if (id) {
        const message = "Has <WITH_UNIT_TESTS> set in XML, but no testclasses";
        const issue = Issue.atIdentifier(id, message, this.getMetadata().key, this.conf.severity);
        issues.push(issue);
      }
    }

    return issues;
  }

  private checkTestMethods(file: ABAPFile, obj: IObject): Issue[] {
    const issues: Issue[] = [];

    for (const c of file.getInfo().listClassDefinitions()) {
      if (c.isLocal === false
          || c.isForTesting === false
          || c.isAbstract === true
          || (c.duration === undefined && c.riskLevel === undefined)) {
        continue;
      }

      if (this.hasTestMethods(c, obj) === false) {
        const message = "Local test class \"" + c.name + "\" has no method FOR TESTING";
        issues.push(Issue.atIdentifier(c.identifier, message, this.getMetadata().key, this.conf.severity));
      }
    }

    return issues;
  }

  /** true if the class or a superclass has a method FOR TESTING, or if a superclass cannot be resolved */
  private hasTestMethods(c: InfoClassDefinition, obj: IObject): boolean {
    const visited = new Set<string>();
    let current: InfoClassDefinition | undefined = c;

    while (current !== undefined) {
      if (current.methods.some(m => m.isForTesting)) {
        return true;
      }
      const superName = current.superClassName?.toUpperCase();
      if (superName === undefined) {
        return false;
      }
      if (visited.has(superName)) {
        return true;
      }
      visited.add(superName);
      current = this.findLocalClass(superName, obj);
    }

    // superclass not resolved, eg. a global class
    return true;
  }

  private findLocalClass(name: string, obj: IObject): InfoClassDefinition | undefined {
    if (!(obj instanceof ABAPObject)) {
      return undefined;
    }
    for (const f of obj.getABAPFiles()) {
      const found = f.getInfo().getClassDefinitionByName(name);
      if (found !== undefined && found.isLocal === true) {
        return found;
      }
    }
    return undefined;
  }

}
